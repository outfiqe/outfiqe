import type { DbClient } from "#types/db.types.js";

import { PICKUP_WAITING_TO_PACK_WHERE } from "../logistics.query-helpers.js";

const FIRST_SPOT_NUMBER = 1;

type HubOrder = { hubId: string; orderId: string };

export const logisticsShelfSpotRepository = {
  async findShelfSpotCount(client: DbClient, hubId: string): Promise<number> {
    const { shelfSpotCount } = await client.hub.findUniqueOrThrow({
      where: { id: hubId },
      select: { shelfSpotCount: true },
    });
    return shelfSpotCount;
  },

  async lockHubForSpotAssignment(client: DbClient, hubId: string): Promise<void> {
    await client.$queryRaw`SELECT id FROM hubs WHERE id = ${hubId}::uuid FOR NO KEY UPDATE`;
  },

  async listPickupsWaitingToPack(
    client: DbClient,
    { hubId, orderId }: HubOrder,
  ): Promise<{ id: string }[]> {
    return client.orderFulfilmentGroup.findMany({
      where: { orderId, hubId, ...PICKUP_WAITING_TO_PACK_WHERE },
      select: { id: true },
    });
  },

  async listPickupStatuses(client: DbClient, { hubId, orderId }: HubOrder) {
    return client.orderFulfilmentGroup.findMany({
      where: { orderId, hubId },
      select: { pickupStatus: true },
    });
  },

  async deleteStaleSpots(client: DbClient, hubId: string): Promise<void> {
    await client.hubShelfSpot.deleteMany({
      where: {
        hubId,
        order: { fulfilmentGroups: { none: { hubId, ...PICKUP_WAITING_TO_PACK_WHERE } } },
      },
    });
  },

  async findSpotNumber(client: DbClient, { hubId, orderId }: HubOrder): Promise<number | null> {
    const spot = await client.hubShelfSpot.findUnique({
      where: { hubId_orderId: { hubId, orderId } },
      select: { spotNumber: true },
    });
    return spot?.spotNumber ?? null;
  },

  async findLowestFreeSpotNumber(
    client: DbClient,
    { hubId, shelfSpotCount }: { hubId: string; shelfSpotCount: number },
  ): Promise<number | null> {
    const [freeSpot] = await client.$queryRaw<{ spotNumber: number }[]>`
      SELECT candidate AS "spotNumber"
      FROM generate_series(${FIRST_SPOT_NUMBER}::int, ${shelfSpotCount}::int) AS candidate
      WHERE NOT EXISTS (
        SELECT 1 FROM hub_shelf_spots
        WHERE hub_id = ${hubId}::uuid AND spot_number = candidate
      )
      ORDER BY candidate
      LIMIT 1`;
    return freeSpot?.spotNumber ?? null;
  },

  async createSpot(client: DbClient, spot: HubOrder & { spotNumber: number }): Promise<void> {
    await client.hubShelfSpot.create({ data: spot });
  },
};

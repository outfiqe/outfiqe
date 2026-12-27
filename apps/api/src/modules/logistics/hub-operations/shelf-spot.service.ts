import type { Prisma } from "#generated/prisma/client.js";

import { isPickupStillComing } from "../shipments/shipment.utils.js";
import type { PickupShelfView } from "./hub-operation.types.js";
import { logisticsShelfSpotRepository } from "./shelf-spot.repository.js";

const SHELF_SPOTS_OFF = 0;

type TransactionClient = Prisma.TransactionClient;

const holdSpotNumber = async (
  tx: TransactionClient,
  { hubId, orderId, shelfSpotCount }: { hubId: string; orderId: string; shelfSpotCount: number },
): Promise<number | null> => {
  const heldSpotNumber = await logisticsShelfSpotRepository.findSpotNumber(tx, { hubId, orderId });
  if (heldSpotNumber !== null) return heldSpotNumber;

  const freeSpotNumber = await logisticsShelfSpotRepository.findLowestFreeSpotNumber(tx, {
    hubId,
    shelfSpotCount,
  });
  if (freeSpotNumber !== null) {
    await logisticsShelfSpotRepository.createSpot(tx, {
      hubId,
      orderId,
      spotNumber: freeSpotNumber,
    });
  }
  return freeSpotNumber;
};

const lockHubAndFreeStaleSpots = async (tx: TransactionClient, hubId: string): Promise<void> => {
  await logisticsShelfSpotRepository.lockHubForSpotAssignment(tx, hubId);
  await logisticsShelfSpotRepository.deleteStaleSpots(tx, hubId);
};

export const logisticsShelfSpotService = {
  async assignShelfSpotInTransaction(
    tx: TransactionClient,
    {
      hubId,
      orderId,
      fulfilmentGroupId,
    }: { hubId: string; orderId: string; fulfilmentGroupId: string },
  ): Promise<PickupShelfView> {
    const shelfSpotCount = await logisticsShelfSpotRepository.findShelfSpotCount(tx, hubId);
    const isInUse = shelfSpotCount > SHELF_SPOTS_OFF;
    if (isInUse) await lockHubAndFreeStaleSpots(tx, hubId);

    const waitingPickups = await logisticsShelfSpotRepository.listPickupsWaitingToPack(tx, {
      hubId,
      orderId,
    });
    const isBagWaitingToPack = waitingPickups.some(({ id }) => id === fulfilmentGroupId);
    const spotNumber =
      isInUse && isBagWaitingToPack
        ? await holdSpotNumber(tx, { hubId, orderId, shelfSpotCount })
        : null;
    const pickups = await logisticsShelfSpotRepository.listPickupStatuses(tx, { hubId, orderId });
    return {
      isInUse,
      isBagWaitingToPack,
      spotNumber,
      bagsAtHub: waitingPickups.length,
      bagsExpected: waitingPickups.length + pickups.filter(isPickupStillComing).length,
    };
  },
};

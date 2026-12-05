import { prisma } from "#db/prisma.js";
import type { Prisma } from "#generated/prisma/client.js";
import type { DbClient } from "#types/db.types.js";

import type { DeliveryZoneRecord, DeliveryZoneSnapshot } from "./delivery-zone.types.js";

const zoneWithLocations = {
  locations: { select: { locationId: true } },
} satisfies Prisma.DeliveryZoneInclude;

type DeliveryZoneScalarInput = {
  name: string;
  standardDeliveryFee: number;
  freeDeliveryThreshold: number;
  codHandlingFee: number;
  minDeliveryDays: number | null;
  maxDeliveryDays: number | null;
};

const toLocationRows = (locationIds: string[]) => locationIds.map((locationId) => ({ locationId }));

export const deliveryZoneRepository = {
  async listAll(): Promise<DeliveryZoneRecord[]> {
    return prisma.deliveryZone.findMany({
      orderBy: [{ countryCode: "asc" }, { isDefault: "desc" }, { name: "asc" }],
      include: zoneWithLocations,
    });
  },

  async findById(id: string, client: DbClient = prisma): Promise<DeliveryZoneRecord | null> {
    return client.deliveryZone.findUnique({ where: { id }, include: zoneWithLocations });
  },

  async findAssignmentsForLocations(locationIds: string[], client: DbClient = prisma) {
    return client.deliveryZoneLocation.findMany({
      where: { locationId: { in: locationIds } },
      select: { locationId: true, zone: { include: zoneWithLocations } },
    });
  },

  async findDefault(
    countryCode: string,
    client: DbClient = prisma,
  ): Promise<DeliveryZoneRecord | null> {
    return client.deliveryZone.findFirst({
      where: { isDefault: true, countryCode },
      include: zoneWithLocations,
    });
  },

  async countForCountry(countryCode: string): Promise<number> {
    return prisma.deliveryZone.count({ where: { countryCode } });
  },

  async create(
    client: DbClient,
    input: DeliveryZoneScalarInput & {
      countryCode: string;
      isDefault: boolean;
      locationIds: string[];
    },
  ): Promise<DeliveryZoneRecord> {
    const { locationIds, ...scalars } = input;
    return client.deliveryZone.create({
      data: {
        ...scalars,
        locations: { create: toLocationRows(locationIds) },
      },
      include: zoneWithLocations,
    });
  },

  async update(
    client: DbClient,
    id: string,
    input: Partial<DeliveryZoneScalarInput> & { locationIds?: string[] },
  ): Promise<DeliveryZoneRecord> {
    const { locationIds, ...scalars } = input;

    if (Object.keys(scalars).length > 0) {
      await client.deliveryZone.update({ where: { id }, data: scalars });
    }

    if (locationIds !== undefined) {
      await client.deliveryZoneLocation.deleteMany({ where: { zoneId: id } });
      if (locationIds.length > 0) {
        await client.deliveryZoneLocation.createMany({
          data: toLocationRows(locationIds).map((locationRow) => ({ ...locationRow, zoneId: id })),
        });
      }
    }

    return client.deliveryZone.findUniqueOrThrow({ where: { id }, include: zoneWithLocations });
  },

  async setDefault(client: DbClient, zoneId: string, countryCode: string): Promise<void> {
    await client.deliveryZone.updateMany({
      where: { isDefault: true, countryCode, id: { not: zoneId } },
      data: { isDefault: false },
    });
    await client.deliveryZone.update({ where: { id: zoneId }, data: { isDefault: true } });
  },

  async delete(id: string): Promise<void> {
    await prisma.deliveryZone.delete({ where: { id } });
  },

  async recordHistory(
    client: DbClient,
    input: {
      zoneId: string;
      changedById: string;
      oldValues: DeliveryZoneSnapshot;
      newValues: DeliveryZoneSnapshot;
    },
  ): Promise<void> {
    await client.deliveryZoneHistory.create({
      data: {
        zoneId: input.zoneId,
        changedById: input.changedById,
        oldValues: input.oldValues as Prisma.InputJsonValue,
        newValues: input.newValues as Prisma.InputJsonValue,
      },
    });
  },

  async listHistory(params: { cursor?: string; limit: number }) {
    return prisma.deliveryZoneHistory.findMany({
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: params.limit + 1,
      ...(params.cursor ? { cursor: { id: params.cursor }, skip: 1 } : {}),
      include: { changedBy: { select: { name: true } }, zone: { select: { name: true } } },
    });
  },
};

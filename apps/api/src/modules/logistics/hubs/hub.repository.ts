import { prisma } from "#db/prisma.js";
import type { Prisma } from "#generated/prisma/client.js";
import type { DbClient } from "#types/db.types.js";

import type {
  CoverageRuleDiff,
  CoverageRuleInput,
  StoredCoverageRule,
} from "../delivery-coverage/coverage.types.js";

export const hubWithPickupCoverage = {
  pickupCoverage: {
    orderBy: { createdAt: "asc" },
    select: { locationId: true, isExcluded: true },
  },
} satisfies Prisma.HubInclude;

export type HubRecord = Prisma.HubGetPayload<{ include: typeof hubWithPickupCoverage }>;

type HubWriteFields = Omit<Prisma.HubUncheckedCreateInput, "id" | "createdAt" | "updatedAt">;

export const logisticsHubRepository = {
  async listHubs(): Promise<HubRecord[]> {
    return prisma.hub.findMany({
      orderBy: [{ isActive: "desc" }, { name: "asc" }],
      include: hubWithPickupCoverage,
    });
  },

  async findHubById(hubId: string, client: DbClient = prisma): Promise<HubRecord | null> {
    return client.hub.findUnique({ where: { id: hubId }, include: hubWithPickupCoverage });
  },

  async createHub(fields: HubWriteFields): Promise<HubRecord> {
    return prisma.hub.create({ data: fields, include: hubWithPickupCoverage });
  },

  async updateHub(hubId: string, fields: HubWriteFields): Promise<HubRecord> {
    return prisma.hub.update({
      where: { id: hubId },
      data: fields,
      include: hubWithPickupCoverage,
    });
  },

  async findStoredPickupCoverage(client: DbClient, hubId: string): Promise<StoredCoverageRule[]> {
    return client.hubPickupCoverage.findMany({
      where: { hubId },
      select: { id: true, locationId: true, isExcluded: true },
    });
  },

  async applyPickupCoverageDiff(
    client: DbClient,
    hubId: string,
    { idsToDelete, rulesToCreate, rulesToUpdate }: CoverageRuleDiff<CoverageRuleInput>,
  ): Promise<void> {
    await client.hubPickupCoverage.deleteMany({ where: { hubId, id: { in: idsToDelete } } });
    await client.hubPickupCoverage.createMany({
      data: rulesToCreate.map(({ locationId, isExcluded }) => ({ hubId, locationId, isExcluded })),
    });
    for (const { id, rule } of rulesToUpdate) {
      await client.hubPickupCoverage.update({
        where: { id },
        data: { isExcluded: rule.isExcluded },
      });
    }
  },
};

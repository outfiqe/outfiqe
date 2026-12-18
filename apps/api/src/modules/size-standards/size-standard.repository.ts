import { prisma } from "#db/prisma.js";
import type { DbClient } from "#types/db.types.js";

import type { OwnedSizeStandardLabel, SizeStandardView } from "./size-standard.types.js";

const sizeStandardViewSelect = {
  id: true,
  name: true,
  labels: { orderBy: { sortOrder: "asc" }, select: { id: true, label: true } },
} as const;

export const sizeStandardRepository = {
  async listActiveForBrand(brandId: string): Promise<SizeStandardView[]> {
    return prisma.brandSizeStandard.findMany({
      where: { brandId, archivedAt: null },
      orderBy: [{ updatedAt: "desc" }, { name: "asc" }],
      select: sizeStandardViewSelect,
    });
  },

  async findActiveForBrand(
    brandId: string,
    standardId: string,
    client: DbClient = prisma,
  ): Promise<SizeStandardView | null> {
    return client.brandSizeStandard.findFirst({
      where: { id: standardId, brandId, archivedAt: null },
      select: sizeStandardViewSelect,
    });
  },

  async create(
    client: DbClient,
    brandId: string,
    name: string,
    labels: string[],
  ): Promise<SizeStandardView> {
    return client.brandSizeStandard.create({
      data: {
        brandId,
        name,
        labels: { create: labels.map((label, sortOrder) => ({ label, sortOrder })) },
      },
      select: sizeStandardViewSelect,
    });
  },

  async update(
    client: DbClient,
    standardId: string,
    { name, labels }: { name?: string; labels?: string[] },
  ): Promise<SizeStandardView> {
    if (labels) {
      await client.brandSizeStandardLabel.deleteMany({
        where: { standardId, label: { notIn: labels } },
      });
      for (const [sortOrder, label] of labels.entries()) {
        await client.brandSizeStandardLabel.upsert({
          where: { standardId_label: { standardId, label } },
          create: { standardId, label, sortOrder },
          update: { sortOrder },
        });
      }
    }

    return client.brandSizeStandard.update({
      where: { id: standardId },
      data: { name, updatedAt: new Date() },
      select: sizeStandardViewSelect,
    });
  },

  async archive(client: DbClient, standardId: string): Promise<void> {
    await client.brandSizeStandard.update({
      where: { id: standardId },
      data: { archivedAt: new Date() },
    });
  },

  async findOwnedLabels(
    brandId: string,
    standardId: string,
    labelIds: string[],
  ): Promise<OwnedSizeStandardLabel[]> {
    return prisma.brandSizeStandardLabel.findMany({
      where: {
        id: { in: labelIds },
        standard: { id: standardId, brandId, archivedAt: null },
      },
      select: { id: true, label: true, sortOrder: true },
    });
  },
};

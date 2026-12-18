import { prisma } from "#db/prisma.js";
import type { DbClient } from "#types/db.types.js";

import type {
  ProductDiscountRecord,
  SetProductDiscountInput,
  UpdateProductDiscountInput,
} from "../product.types.js";

export const productDiscountRepository = {
  async findActiveDiscount(
    productId: string,
    client: DbClient = prisma,
  ): Promise<ProductDiscountRecord | null> {
    const now = new Date();
    return client.productDiscount.findFirst({
      where: {
        productId,
        isActive: true,
        startsAt: { lte: now },
        OR: [{ endsAt: null }, { endsAt: { gte: now } }],
      },
      orderBy: { createdAt: "desc" },
    });
  },

  async findEligibilityAttributesByIds(
    productIds: string[],
  ): Promise<Map<string, { brandId: string; productTypeId: string; categoryIds: string[] }>> {
    if (productIds.length === 0) return new Map();

    const rows = await prisma.product.findMany({
      where: { id: { in: productIds } },
      select: {
        id: true,
        brandId: true,
        productTypeId: true,
        categories: { select: { id: true } },
      },
    });

    return new Map(
      rows.map((row) => [
        row.id,
        {
          brandId: row.brandId,
          productTypeId: row.productTypeId,
          categoryIds: row.categories.map((category) => category.id),
        },
      ]),
    );
  },

  async findActiveDiscountsByProductIds(
    productIds: string[],
    at: Date,
  ): Promise<Map<string, ProductDiscountRecord & { productId: string }>> {
    if (productIds.length === 0) return new Map();

    const rows = await prisma.productDiscount.findMany({
      where: {
        productId: { in: productIds },
        isActive: true,
        startsAt: { lte: at },
        OR: [{ endsAt: null }, { endsAt: { gte: at } }],
      },
      orderBy: { createdAt: "desc" },
    });

    const byProductId = new Map<string, ProductDiscountRecord & { productId: string }>();
    for (const row of rows) {
      if (!byProductId.has(row.productId)) byProductId.set(row.productId, row);
    }
    return byProductId;
  },

  async createDiscount(
    client: DbClient,
    productId: string,
    input: SetProductDiscountInput,
  ): Promise<ProductDiscountRecord> {
    await client.productDiscount.updateMany({
      where: { productId, isActive: true },
      data: { isActive: false },
    });
    return client.productDiscount.create({ data: { productId, ...input } });
  },

  async updateDiscount(
    client: DbClient,
    id: string,
    input: UpdateProductDiscountInput,
  ): Promise<ProductDiscountRecord> {
    return client.productDiscount.update({ where: { id }, data: input });
  },

  async deactivateDiscount(client: DbClient, id: string): Promise<void> {
    await client.productDiscount.update({ where: { id }, data: { isActive: false } });
  },
};

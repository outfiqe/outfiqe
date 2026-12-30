import type { ProductAudience } from "@outfiqe/utils";

import { prisma } from "#db/prisma.js";
import { Prisma } from "#generated/prisma/client.js";
import type { DbClient } from "#types/db.types.js";

import { toWithTotalStockAndSizes, withReviewDetails } from "../product.query-helpers.js";
import type { ProductAudienceRow, ProductForReview } from "../product.types.js";

export const productAudienceRepository = {
  async lockAudiencesForBrand(
    client: DbClient,
    brandId: string,
    productIds: string[],
  ): Promise<ProductAudienceRow[]> {
    const idParameters = productIds.map((productId) => Prisma.sql`${productId}::uuid`);
    return client.$queryRaw<ProductAudienceRow[]>(Prisma.sql`
      SELECT id, audience FROM products
      WHERE id IN (${Prisma.join(idParameters)})
        AND brand_id = ${brandId}::uuid
        AND deleted_at IS NULL
      ORDER BY id
      FOR UPDATE
    `);
  },

  async setAudienceForBrand(
    client: DbClient,
    brandId: string,
    productIds: string[],
    audience: ProductAudience,
  ): Promise<number> {
    const { count } = await client.product.updateMany({
      where: { id: { in: productIds }, brandId, deletedAt: null },
      data: { audience },
    });
    return count;
  },

  async countUnlabelledByBrand(brandId: string): Promise<number> {
    return prisma.product.count({ where: { brandId, deletedAt: null, audience: null } });
  },

  async findLiveAudience(productId: string): Promise<ProductAudienceRow | null> {
    return prisma.product.findFirst({
      where: { id: productId, deletedAt: null },
      select: { id: true, audience: true },
    });
  },

  async setAudience(productId: string, audience: ProductAudience): Promise<ProductForReview> {
    const row = await prisma.product.update({
      where: { id: productId, deletedAt: null },
      data: { audience },
      include: withReviewDetails,
    });
    return toWithTotalStockAndSizes(row);
  },
};

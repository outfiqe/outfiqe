import type { ProductAudience } from "@outfiqe/utils";

import { BrandPermission } from "#constants/enums/brand-permission.enum.js";
import { prisma } from "#db/prisma.js";
import { requireBrandAccess } from "#lib/brand-guard.utils.js";
import type { BrandActor } from "#modules/brand-activity/brand-activity.types.js";

import { recordProductAudiencesChanged } from "../product.activity.js";
import { productErrors } from "../product.errors.js";
import type { BulkUpdateProductAudienceBody } from "../product.schemas.js";
import type {
  ProductAudienceSummary,
  ProductAudienceUpdateResult,
  StaffAudienceUpdate,
} from "../product.types.js";
import { toReviewSummary } from "../product.utils.js";
import { productAudienceRepository } from "./audience.repository.js";

export const productAudienceService = {
  async getMineAudienceSummary(actor: BrandActor): Promise<ProductAudienceSummary> {
    const brandId = await requireBrandAccess(actor, BrandPermission.PRODUCTS_VIEW);
    const unlabelledCount = await productAudienceRepository.countUnlabelledByBrand(brandId);
    return { unlabelledCount };
  },

  async setMineAudience(
    actor: BrandActor,
    { productIds, audience }: BulkUpdateProductAudienceBody,
  ): Promise<ProductAudienceUpdateResult> {
    const brandId = await requireBrandAccess(actor, BrandPermission.PRODUCTS_EDIT);

    const updatedCount = await prisma.$transaction(async (tx) => {
      const ownedProducts = await productAudienceRepository.lockAudiencesForBrand(
        tx,
        brandId,
        productIds,
      );
      if (ownedProducts.length !== productIds.length) throw productErrors.notFound();

      const count = await productAudienceRepository.setAudienceForBrand(
        tx,
        brandId,
        productIds,
        audience,
      );
      const relabelledProducts = ownedProducts.filter((product) => product.audience !== audience);
      await recordProductAudiencesChanged(tx, { brandId, actor, audience, relabelledProducts });
      return count;
    });

    return { updatedCount };
  },

  async setAudienceForReview(
    productId: string,
    audience: ProductAudience,
  ): Promise<StaffAudienceUpdate> {
    const current = await productAudienceRepository.findLiveAudience(productId);
    if (!current) throw productErrors.notFound();

    const product = await productAudienceRepository.setAudience(productId, audience);
    return { product: toReviewSummary(product), hasChanged: current.audience !== audience };
  },
};

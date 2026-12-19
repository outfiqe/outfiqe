import { env } from "#config/env.config.js";
import { BrandMemberTagAccess, TagAuthorKind } from "#generated/prisma/enums.js";
import { orderRepository } from "#modules/orders/order.repository.js";
import type { ProductRecord } from "#modules/products/product.types.js";

import { creatorLookErrors } from "../creator-look.errors.js";
import type { ResolvedTagReview } from "../creator-look.types.js";
import { creatorLookTagReviewRepository } from "./tag-review.repository.js";
import { resolveTagReviewStatus } from "./tag-review.utils.js";

type ResolvedTag = Omit<ResolvedTagReview, "taggedAs"> & { productId: string; brandId: string };

export const resolveTagReviewForProducts = async (
  creatorId: string,
  authorKind: TagAuthorKind,
  productIds: string[],
  productsById: Map<string, ProductRecord>,
): Promise<Map<string, ResolvedTag>> => {
  const resolved = new Map<string, ResolvedTag>();
  if (productIds.length === 0) return resolved;

  const brandIds: string[] = [];
  for (const productId of productIds) {
    const brandId = productsById.get(productId)?.brandId;
    if (brandId && !brandIds.includes(brandId)) brandIds.push(brandId);
  }

  const [policies, settledPurchasedProductIds, trustedBrandIds] = await Promise.all([
    creatorLookTagReviewRepository.listBrandTagPolicies(brandIds),
    orderRepository.listSettledPurchasedProductIds(creatorId, productIds),
    creatorLookTagReviewRepository.listTrustedBrandIds(creatorId, brandIds),
  ]);
  const policyByBrandId = new Map(policies.map((policy) => [policy.id, policy]));
  const verifiedBuyerProductIds = new Set(settledPurchasedProductIds);

  const refusedProductNames: string[] = [];
  for (const productId of productIds) {
    const brandId = productsById.get(productId)?.brandId;
    if (!brandId) continue;
    const policy = policyByBrandId.get(brandId);
    if (!policy) continue;
    const refusesMembers =
      authorKind === TagAuthorKind.MEMBER &&
      policy.memberTagAccess === BrandMemberTagAccess.MUSES_ONLY;
    if (refusesMembers) {
      refusedProductNames.push(productsById.get(productId)?.name ?? "this product");
      continue;
    }

    resolved.set(productId, {
      productId,
      brandId,
      ...resolveTagReviewStatus({
        featureEnabled: env.TAG_REVIEW_ENABLED,
        brandPolicy: policy.tagReviewPolicy,
        autoApproveVerifiedBuyers: policy.autoApproveVerifiedBuyers,
        isVerifiedBuyer: verifiedBuyerProductIds.has(productId),
        isTrustedCreator: trustedBrandIds.has(brandId),
        authorKind,
        memberTagAccess: policy.memberTagAccess,
      }),
    });
  }

  if (refusedProductNames.length > 0) {
    throw creatorLookErrors.brandAllowsMusesOnly(refusedProductNames);
  }
  return resolved;
};

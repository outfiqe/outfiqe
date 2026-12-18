import {
  STAFF_OWN_BRAND_PURCHASE_ATTEMPT,
  STAFF_OWN_BRAND_SWAP_ATTEMPT,
} from "#modules/brand-activity/brand-activity.constants.js";
import { brandActivityRecorder } from "#modules/brand-activity/brand-activity.recorder.js";
import { brandErrors } from "#modules/brands/brand.errors.js";
import { brandRepository } from "#modules/brands/brand.repository.js";
import type { DbClient } from "#types/db.types.js";

const refuseWhenOwnBrandsFound = async (
  userId: string,
  ownBrandIds: string[],
  attemptedPermission: string,
  buildError: () => Error,
): Promise<void> => {
  if (ownBrandIds.length === 0) return;
  await Promise.all(
    ownBrandIds.map((brandId) =>
      brandActivityRecorder.recordDeniedAccess({ brandId, userId, attemptedPermission }),
    ),
  );
  throw buildError();
};

export const assertNotBuyingOwnBrand = async (
  userId: string,
  brandIds: string[],
  client: DbClient,
): Promise<void> => {
  if (brandIds.length === 0) return;
  const ownBrandIds = await brandRepository.listBrandIdsUserWorksFor(userId, brandIds, client);
  await refuseWhenOwnBrandsFound(
    userId,
    ownBrandIds,
    STAFF_OWN_BRAND_PURCHASE_ATTEMPT,
    brandErrors.staffOwnBrandPurchase,
  );
};

export const assertNotAddingOwnBrandProductsToBag = async (
  userId: string,
  productIds: string[],
): Promise<void> => {
  if (productIds.length === 0) return;
  const ownBrandIds = await brandRepository.listBrandIdsUserWorksForAmongProducts(
    userId,
    productIds,
  );
  await refuseWhenOwnBrandsFound(
    userId,
    ownBrandIds,
    STAFF_OWN_BRAND_PURCHASE_ATTEMPT,
    brandErrors.staffOwnBrandPurchase,
  );
};

export const assertNotSwappingInOwnBrand = async (
  userId: string,
  brandId: string,
  client: DbClient,
): Promise<void> => {
  const ownBrandIds = await brandRepository.listBrandIdsUserWorksFor(userId, [brandId], client);
  await refuseWhenOwnBrandsFound(
    userId,
    ownBrandIds,
    STAFF_OWN_BRAND_SWAP_ATTEMPT,
    brandErrors.staffOwnBrandSwap,
  );
};

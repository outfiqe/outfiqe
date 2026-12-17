import { HTTP_STATUS } from "#constants/http.constants.js";
import { prisma } from "#db/prisma.js";
import {
  AccountStatus,
  BrandActivityAction,
  BrandRole,
  FollowTargetType,
} from "#generated/prisma/enums.js";
import { requireBrandMembership, requireBrandOwnership } from "#lib/brand-guard.utils.js";
import { buildCursorPage } from "#lib/pagination.utils.js";
import { AppError } from "#middlewares/error-handler.js";
import { BRAND_ACTIVITY_TARGET_TYPE } from "#modules/brand-activity/brand-activity.constants.js";
import { brandActivityRepository } from "#modules/brand-activity/brand-activity.repository.js";
import type { BrandActor } from "#modules/brand-activity/brand-activity.types.js";
import { diffTrackedFields, hasChanges } from "#modules/brand-activity/brand-activity.utils.js";
import { followRepository } from "#modules/follows/follow.repository.js";
import { imageProcessingService } from "#modules/image-processing/image-processing.service.js";

import { BRAND_PROFILE_ACTIVITY_FIELDS } from "./brand.constants.js";
import { brandErrors } from "./brand.errors.js";
import { brandRepository } from "./brand.repository.js";
import type { ListBrandsQuery, UpdateBrandProfileBody } from "./brand.schemas.js";
import type {
  BrandProfile,
  PublicBrandPage,
  PublicBrandProfile,
  WorkspaceBrandSummary,
} from "./brand.types.js";
import {
  toBrandProfileActivityState,
  toPublicBrandProfile,
  toWorkspaceBrandSummary,
} from "./brand.utils.js";

export const brandService = {
  async assertActive(brandId: string): Promise<void> {
    const accountStatus = await brandRepository.findAccountStatus(brandId);
    if (!accountStatus) {
      throw new AppError("BRAND_NOT_FOUND", "Brand not found.", HTTP_STATUS.NOT_FOUND);
    }
    if (accountStatus !== AccountStatus.ACTIVE) {
      throw new AppError(
        "BRAND_SUSPENDED",
        "This brand's account is suspended and can't be acted on right now.",
        HTTP_STATUS.FORBIDDEN,
      );
    }
  },

  async getMyBrand(userId: string): Promise<BrandProfile> {
    const profile = await brandRepository.findByMemberUserId(userId);

    if (!profile) {
      throw brandErrors.brandNotFound();
    }

    await brandService.assertActive(profile.brand.id);

    return profile;
  },

  async getWorkspaceBrand(actor: BrandActor): Promise<WorkspaceBrandSummary> {
    const brandId = await requireBrandMembership(actor);
    const brand = await brandRepository.findById(brandId);
    if (!brand) throw brandErrors.brandNotFound();
    return toWorkspaceBrandSummary(brand);
  },

  async updateMyBrand(actor: BrandActor, input: UpdateBrandProfileBody): Promise<BrandProfile> {
    const { userId } = actor;
    const brandId = await requireBrandOwnership(actor);

    const linkedAssetIds = [input.bannerImageAssetId, input.avatarImageAssetId].filter(
      (assetId): assetId is string => Boolean(assetId),
    );
    if (linkedAssetIds.length > 0) {
      await imageProcessingService.assertAssetsOwnedBy(linkedAssetIds, userId);
    }

    const brand = await prisma.$transaction(async (tx) => {
      const before = await brandRepository.findById(brandId, tx);
      if (!before) throw brandErrors.brandNotFound();
      const after = await brandRepository.update(tx, brandId, input);
      const changes = diffTrackedFields(
        toBrandProfileActivityState(before),
        toBrandProfileActivityState(after),
        BRAND_PROFILE_ACTIVITY_FIELDS,
      );
      if (hasChanges(changes)) {
        await brandActivityRepository.insert(tx, {
          brandId,
          actor,
          action: BrandActivityAction.BRAND_PROFILE_UPDATED,
          target: { type: BRAND_ACTIVITY_TARGET_TYPE.BRAND, id: brandId },
          changes,
        });
      }
      return after;
    });
    return { brand, membershipRole: BrandRole.OWNER };
  },

  async getPublicProfile(id: string, viewerId?: string): Promise<PublicBrandProfile> {
    const brand = await brandRepository.findById(id);
    if (!brand) throw new AppError("NOT_FOUND", "Brand not found.", HTTP_STATUS.NOT_FOUND);

    const [productCount, isFollowing, contactUserId] = await Promise.all([
      brandRepository.countApprovedProducts(id),
      viewerId ? followRepository.isFollowing(viewerId, FollowTargetType.BRAND, id) : false,
      brandRepository.findOwnerUserId(id),
    ]);

    return toPublicBrandProfile(brand, productCount, isFollowing, contactUserId);
  },

  async listPublic(query: ListBrandsQuery, viewerId?: string): Promise<PublicBrandPage> {
    const [rows, total] = await Promise.all([
      brandRepository.listPublic({ cursor: query.cursor, limit: query.limit, q: query.q }),
      brandRepository.countAll(query.q),
    ]);

    const { items: brandRows, nextCursor } = buildCursorPage(rows, query.limit, (row) => row.id);

    const followingIds = viewerId
      ? await followRepository.listFollowingIdsAmong(
          viewerId,
          FollowTargetType.BRAND,
          brandRows.map((row) => row.id),
        )
      : [];
    const followingIdSet = new Set(followingIds);

    return {
      brands: brandRows.map((brand) =>
        toPublicBrandProfile(brand, brand.productCount, followingIdSet.has(brand.id)),
      ),
      nextCursor,
      total,
    };
  },
};

import { subDays } from "date-fns/subDays";

import { DomainEvents, eventBus } from "#events/event-bus.js";
import type { UserRole } from "#generated/prisma/enums.js";
import { LookDiscoveryStatus, PostLayout, TagReviewStatus } from "#generated/prisma/enums.js";
import type { AfterCommitEffect } from "#lib/after-commit.utils.js";
import { assertContentAllowed } from "#lib/content-check.utils.js";
import { isApprovedCreator } from "#lib/creator-guard.utils.js";
import { extractHashtags } from "#lib/hashtags.utils.js";
import { requireCanPublish } from "#lib/publish-guard.utils.js";
import logger from "#lib/winston.utils.js";
import type { AssetShapeRow } from "#modules/image-processing/image-processing.repository.js";
import { imageProcessingService } from "#modules/image-processing/image-processing.service.js";
import { PLATFORM_AUDIT_ACTION } from "#modules/platform-audit/platform-audit.constants.js";
import { platformAudit } from "#modules/platform-audit/platform-audit.service.js";
import { platformSettingsService } from "#modules/platform-settings/platform-settings.service.js";
import { productRepository } from "#modules/products/product.repository.js";
import { productService } from "#modules/products/product.service.js";
import type { ProductRecord } from "#modules/products/product.types.js";
import { userRepository } from "#modules/users/user.repository.js";
import { describeError } from "#redis/redis.utils.js";
import type { DbClient } from "#types/db.types.js";

import { creatorLookCommentService } from "./comments/comment.service.js";
import {
  DUPLICATE_IMAGE_LOOKBACK_DAYS,
  POSTING_QUOTA_WINDOW_MS,
} from "./creator-look.constants.js";
import { creatorLookErrors } from "./creator-look.errors.js";
import { isPlatformModerator } from "./creator-look.guards.js";
import { creatorLookRepository } from "./creator-look.repository.js";
import type {
  AdminListLooksQuery,
  CreateCreatorLookBody,
  SetLookDiscoveryBody,
  UpdateCreatorLookBody,
} from "./creator-look.schemas.js";
import type {
  AdminLookPage,
  CreatorLookEditDetail,
  CreatorLookSummary,
  LookOutfitSource,
  ResolvedTagReview,
} from "./creator-look.types.js";
import {
  isPhotoShapeMatchingLayout,
  listNewPhotos,
  resolveInitialDiscoveryStatus,
  resolvePostsPerWindowQuota,
} from "./creator-look.utils.js";
import { creatorLookEngagementService } from "./engagement/engagement.service.js";
import { creatorLookFeedService } from "./feed/feed.service.js";
import { resolveTagReviewForProducts } from "./tag-review/tag-review.service.js";
import { creatorLookTrendingService } from "./trending/trending.service.js";

const MAX_TAGGED_PRODUCTS_SETTING = "outfit.maxItemsPerBoard";
const NO_CAPTION = "";
const CREATOR_LOOK_AUDIT_TARGET = "CreatorLook";

const requireOwnedLook = async (lookId: string, userId: string): Promise<CreatorLookEditDetail> => {
  const look = await creatorLookRepository.findOwnedById(lookId, userId);
  if (!look) throw creatorLookErrors.dropNotFound();
  return look;
};

const readMaxTaggedProducts = (): Promise<number> =>
  platformSettingsService.get(MAX_TAGGED_PRODUCTS_SETTING);

const assertWithinTagLimit = async (taggedProductCount: number): Promise<void> => {
  const maxTaggedProducts = await readMaxTaggedProducts();
  if (taggedProductCount > maxTaggedProducts) {
    throw creatorLookErrors.tooManyTaggedProducts(maxTaggedProducts);
  }
};

const assertWithinPostingQuota = async ({
  userId,
  isApprovedMuse,
  accountCreatedAt,
  now,
}: {
  userId: string;
  isApprovedMuse: boolean;
  accountCreatedAt: Date;
  now: Date;
}): Promise<void> => {
  const windowStart = new Date(now.getTime() - POSTING_QUOTA_WINDOW_MS);
  const postsInWindow = await creatorLookRepository.countPostedSince(userId, windowStart);
  const quota = resolvePostsPerWindowQuota({ isApprovedMuse, accountCreatedAt, now });
  if (postsInWindow >= quota) throw creatorLookErrors.postingQuotaReached();
};

const findDuplicateLookIdOrNull = async (
  creatorId: string,
  imageAssetIds: (string | null)[] | undefined,
  now: Date,
): Promise<string | null> => {
  try {
    return await creatorLookRepository.findLookWithDuplicateImage({
      creatorId,
      imageAssetIds: (imageAssetIds ?? []).filter((assetId): assetId is string => assetId !== null),
      since: subDays(now, DUPLICATE_IMAGE_LOOKBACK_DAYS),
    });
  } catch (duplicateCheckError) {
    logger.error(`Duplicate image check failed: ${describeError(duplicateCheckError)}`);
    return null;
  }
};

const requireApprovedProducts = async (
  productIds: string[],
): Promise<Map<string, ProductRecord>> => {
  const products = await productRepository.findApprovedByIds(productIds);
  if (products.length !== productIds.length) throw creatorLookErrors.productNotAvailable();
  return new Map(products.map((product) => [product.id, product]));
};

const DEFAULT_POST_LAYOUT = PostLayout.PORTRAIT;

const assertNewPhotosMatchShape = async ({
  userId,
  imageUrls,
  imageAssetIds,
  layout,
  existingImageUrls,
}: {
  userId: string;
  imageUrls: string[];
  imageAssetIds: (string | null)[] | undefined;
  layout: PostLayout;
  existingImageUrls: ReadonlySet<string>;
}): Promise<void> => {
  const suppliedAssetIds = (imageAssetIds ?? []).filter(
    (assetId): assetId is string => assetId !== null,
  );
  const shapesByAssetId = await imageProcessingService.findOwnedAssetShapes(
    suppliedAssetIds,
    userId,
  );

  for (const { url, imageAssetId } of listNewPhotos(imageUrls, imageAssetIds, existingImageUrls)) {
    const assetShape: AssetShapeRow | undefined = imageAssetId
      ? shapesByAssetId.get(imageAssetId)
      : undefined;
    if (!assetShape) throw creatorLookErrors.photoAssetRequired();
    if (assetShape.sourceUrl !== url) throw creatorLookErrors.photoSourceMismatch();
    if (!isPhotoShapeMatchingLayout(assetShape, layout)) {
      throw creatorLookErrors.photoShapeMismatch();
    }
  }
};

const validateLookBody = async (
  userId: string,
  {
    taggedProducts,
    imageUrls,
    imageAssetIds,
    caption,
  }: CreateCreatorLookBody | UpdateCreatorLookBody,
  photoRules: { layout: PostLayout; existingImageUrls: ReadonlySet<string> },
) => {
  await assertWithinTagLimit(taggedProducts.length);
  assertContentAllowed(caption);
  const productIds = taggedProducts.map((tag) => tag.productId);
  const productsById = await requireApprovedProducts(productIds);
  await assertNewPhotosMatchShape({ userId, imageUrls, imageAssetIds, ...photoRules });

  const [coverImageUrl, ...restImageUrls] = imageUrls;
  if (!coverImageUrl) throw creatorLookErrors.imageRequired();

  const nonEmptyImageUrls: [string, ...string[]] = [coverImageUrl, ...restImageUrls];
  return { productIds, productsById, nonEmptyImageUrls };
};

const assertTagsOnlyAddedByMuse = async (
  userId: string,
  incomingTags: UpdateCreatorLookBody["taggedProducts"],
  existing: CreatorLookEditDetail,
): Promise<void> => {
  const existingProductIds = new Set(existing.taggedProducts.map((tag) => tag.productId));
  const addsNewTag = incomingTags.some((tag) => !existingProductIds.has(tag.productId));
  if (!addsNewTag) return;

  const user = await userRepository.findById(userId);
  if (!user || !isApprovedCreator(user)) throw creatorLookErrors.taggingRequiresMuse();
};

const toResolvedTagReview = (resolved: ResolvedTagReview | undefined): ResolvedTagReview => ({
  reviewStatus: resolved?.reviewStatus ?? TagReviewStatus.PENDING,
  approvalSource: resolved?.approvalSource ?? null,
});

const publishTagEvents = async ({
  lookId,
  creatorId,
  approvedProductIds,
  pendingProductIds,
  brandIdOfProduct,
}: {
  lookId: string;
  creatorId: string;
  approvedProductIds: string[];
  pendingProductIds: string[];
  brandIdOfProduct: (productId: string) => string | undefined;
}): Promise<void> => {
  for (const productId of approvedProductIds) {
    await eventBus.publish(DomainEvents.PRODUCT_TAGGED, { lookId, creatorId, productId });
  }
  for (const productId of pendingProductIds) {
    const brandId = brandIdOfProduct(productId);
    if (!brandId) continue;
    await eventBus.publish(DomainEvents.PRODUCT_TAG_SUBMITTED, {
      lookId,
      creatorId,
      productId,
      brandId,
    });
  }
};

export const creatorLookService = {
  async readLimits(): Promise<{ maxTaggedProducts: number }> {
    return { maxTaggedProducts: await readMaxTaggedProducts() };
  },

  async create(
    userId: string,
    body: CreateCreatorLookBody,
    outfitSource?: LookOutfitSource,
  ): Promise<CreatorLookSummary> {
    const { taggedProducts, imageAssetIds, caption, layout, category } = body;
    const now = new Date();
    const { user, isApprovedMuse } = await requireCanPublish(userId, now);
    if (!isApprovedMuse && taggedProducts.length > 0) throw creatorLookErrors.taggingRequiresMuse();
    await assertWithinPostingQuota({
      userId,
      isApprovedMuse,
      accountCreatedAt: user.createdAt,
      now,
    });
    const { productIds, productsById, nonEmptyImageUrls } = await validateLookBody(userId, body, {
      layout: layout ?? DEFAULT_POST_LAYOUT,
      existingImageUrls: new Set(),
    });

    const resolvedTags = await resolveTagReviewForProducts(userId, productIds, productsById);

    const duplicateOfLookId = await findDuplicateLookIdOrNull(userId, imageAssetIds, now);
    const discoveryStatus = duplicateOfLookId
      ? LookDiscoveryStatus.HELD_REVIEW
      : resolveInitialDiscoveryStatus({
          isApprovedMuse,
          accountCreatedAt: user.createdAt,
          postingRestrictedUntil: user.postingRestrictedUntil,
          now,
        });

    const look = await creatorLookRepository.create({
      creatorId: userId,
      outfitSource,
      imageUrls: nonEmptyImageUrls,
      imageAssetIds,
      caption,
      layout,
      category,
      discoveryStatus,
      discoveryHeldAt: discoveryStatus === LookDiscoveryStatus.ELIGIBLE ? null : now,
      duplicateOfLookId,
      taggedProducts: taggedProducts.map((tag) => ({
        ...tag,
        ...toResolvedTagReview(resolvedTags.get(tag.productId)),
      })),
      hashtags: extractHashtags(caption ?? NO_CAPTION),
    });

    const approvedProductIds = productIds.filter(
      (productId) => resolvedTags.get(productId)?.reviewStatus === TagReviewStatus.APPROVED,
    );
    const pendingProductIds = productIds.filter(
      (productId) => !approvedProductIds.includes(productId),
    );

    await Promise.all(
      approvedProductIds.map((productId) => productService.recountWornBy(productId)),
    );

    await eventBus.publish(DomainEvents.LOOK_CREATED, {
      lookId: look.id,
      creatorId: userId,
      createdAt: look.createdAt.toISOString(),
    });
    await publishTagEvents({
      lookId: look.id,
      creatorId: userId,
      approvedProductIds,
      pendingProductIds,
      brandIdOfProduct: (productId) => resolvedTags.get(productId)?.brandId,
    });

    return look;
  },

  async getOwn(lookId: string, userId: string): Promise<CreatorLookEditDetail> {
    return requireOwnedLook(lookId, userId);
  },

  async update(
    lookId: string,
    userId: string,
    body: UpdateCreatorLookBody,
  ): Promise<CreatorLookSummary> {
    const { taggedProducts, imageAssetIds, caption, category } = body;
    const existing = await requireOwnedLook(lookId, userId);
    await assertTagsOnlyAddedByMuse(userId, taggedProducts, existing);
    const {
      productIds: incomingProductIds,
      productsById,
      nonEmptyImageUrls,
    } = await validateLookBody(userId, body, {
      layout: existing.layout,
      existingImageUrls: new Set(existing.imageUrls),
    });

    const existingImageUrls = new Set(existing.imageUrls);
    const duplicateOfLookId = await findDuplicateLookIdOrNull(
      userId,
      listNewPhotos(body.imageUrls, imageAssetIds, existingImageUrls).map(
        ({ imageAssetId }) => imageAssetId,
      ),
      new Date(),
    );

    const previousProductIds = new Set(existing.taggedProducts.map((tag) => tag.productId));
    const addedProductIds = incomingProductIds.filter(
      (productId) => !previousProductIds.has(productId),
    );
    const resolvedAddedTags = await resolveTagReviewForProducts(
      userId,
      addedProductIds,
      productsById,
    );
    const newTagStatuses = new Map<string, ResolvedTagReview>(
      addedProductIds.map((productId) => [
        productId,
        toResolvedTagReview(resolvedAddedTags.get(productId)),
      ]),
    );

    const { summary, newlyApprovedProductIds, submittedProductIds, removedProductIds } =
      await creatorLookRepository.update(lookId, {
        imageUrls: nonEmptyImageUrls,
        imageAssetIds,
        caption,
        category,
        taggedProducts,
        newTagStatuses,
        duplicateOfLookId,
        hashtags: extractHashtags(caption ?? NO_CAPTION),
      });

    const recountProductIds = [...new Set([...removedProductIds, ...newlyApprovedProductIds])];
    await Promise.all(
      recountProductIds.map((productId) => productService.recountWornBy(productId)),
    );

    await publishTagEvents({
      lookId,
      creatorId: userId,
      approvedProductIds: newlyApprovedProductIds,
      pendingProductIds: submittedProductIds,
      brandIdOfProduct: (productId) => productsById.get(productId)?.brandId,
    });

    return summary;
  },

  async remove(lookId: string, principal: { userId: string; role: UserRole }): Promise<void> {
    const existing = await creatorLookRepository.findActiveByIdForRemoval(lookId);
    if (!existing) throw creatorLookErrors.dropNotFound();

    const isOwner = existing.creatorId === principal.userId;
    const isModerator = !isOwner && (await isPlatformModerator(principal));
    if (!isOwner && !isModerator) throw creatorLookErrors.dropNotFound();

    await creatorLookRepository.softDelete(lookId);

    await Promise.all(
      existing.taggedProducts.map((tag) => productService.recountWornBy(tag.productId)),
    );

    if (isModerator) {
      await platformAudit.record({
        actorUserId: principal.userId,
        action: PLATFORM_AUDIT_ACTION.CREATOR_LOOK_REMOVED_BY_ADMIN,
        summary: `Removed a drop by ${existing.creatorId}`,
        onBehalfOfUserId: existing.creatorId,
        targetType: CREATOR_LOOK_AUDIT_TARGET,
        targetId: lookId,
      });
    }
  },

  async removeReportedLook(
    lookId: string,
    moderatorId: string,
    tx: DbClient,
  ): Promise<AfterCommitEffect> {
    const existing = await creatorLookRepository.findActiveByIdForRemoval(lookId, tx);
    if (!existing) throw creatorLookErrors.dropNotFound();

    await creatorLookRepository.softDelete(lookId, tx);

    return async () => {
      await Promise.all(
        existing.taggedProducts.map((tag) => productService.recountWornBy(tag.productId)),
      );
      await platformAudit.record({
        actorUserId: moderatorId,
        action: PLATFORM_AUDIT_ACTION.CREATOR_LOOK_REMOVED_BY_ADMIN,
        summary: `Removed a drop by ${existing.creatorId}`,
        onBehalfOfUserId: existing.creatorId,
        targetType: CREATOR_LOOK_AUDIT_TARGET,
        targetId: lookId,
      });
    };
  },

  async setDiscoveryStatus(
    lookId: string,
    discoveryStatus: SetLookDiscoveryBody["discoveryStatus"],
    moderatorId: string,
  ): Promise<SetLookDiscoveryBody> {
    const discoveryHeldAt = discoveryStatus === LookDiscoveryStatus.SUPPRESSED ? new Date() : null;
    const updated = await creatorLookRepository.setDiscoveryStatus(
      lookId,
      discoveryStatus,
      discoveryHeldAt,
    );
    if (!updated) throw creatorLookErrors.dropNotFound();

    await platformAudit.record({
      actorUserId: moderatorId,
      action: PLATFORM_AUDIT_ACTION.CREATOR_LOOK_DISCOVERY_SET_BY_ADMIN,
      summary: `Set a drop by ${updated.creatorId} from ${updated.previousDiscoveryStatus} to ${discoveryStatus}`,
      onBehalfOfUserId: updated.creatorId,
      targetType: CREATOR_LOOK_AUDIT_TARGET,
      targetId: lookId,
    });

    return { discoveryStatus };
  },

  async adminListLooks(query: AdminListLooksQuery): Promise<AdminLookPage> {
    return creatorLookRepository.adminListLooks(query);
  },

  ...creatorLookFeedService,

  ...creatorLookTrendingService,

  ...creatorLookEngagementService,

  ...creatorLookCommentService,
};

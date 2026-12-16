import { BrandPermission } from "#constants/enums/brand-permission.enum.js";
import { prisma } from "#db/prisma.js";
import { DomainEvents, eventBus } from "#events/event-bus.js";
import type { TagRejectionReason } from "#generated/prisma/enums.js";
import {
  BrandActivityAction,
  TagApprovalSource,
  TagReviewStatus,
} from "#generated/prisma/enums.js";
import { requireBrandAccess } from "#lib/brand-guard.utils.js";
import { canTransitionTagReview } from "#lib/tag-review.utils.js";
import { BRAND_ACTIVITY_TARGET_TYPE } from "#modules/brand-activity/brand-activity.constants.js";
import { brandActivityRepository } from "#modules/brand-activity/brand-activity.repository.js";
import type { BrandActor } from "#modules/brand-activity/brand-activity.types.js";
import { toAddedField } from "#modules/brand-activity/brand-activity.utils.js";
import { productService } from "#modules/products/product.service.js";
import type { DbClient } from "#types/db.types.js";

import { tagReviewErrors } from "./tag-review.errors.js";
import { tagReviewRepository } from "./tag-review.repository.js";
import type {
  ApproveTagBody,
  ListMetricTagsQuery,
  ListTagReviewsQuery,
  RejectTagBody,
} from "./tag-review.schemas.js";
import type {
  ReviewableTag,
  TagReviewMetrics,
  TagReviewMetricTagPage,
  TagReviewQueuePage,
  TransitionableTag,
} from "./tag-review.types.js";

type TagRejection = { reason: TagRejectionReason; note: string | null };

type RecordTagActivity = (tx: DbClient) => Promise<void>;

const requireReviewableTag = async (userId: string, tagId: string): Promise<ReviewableTag> => {
  await requireBrandAccess(userId, BrandPermission.TAG_REVIEWS_MANAGE);
  const brandIds = await tagReviewRepository.listMemberBrandIds(userId);
  const tag = await tagReviewRepository.findReviewableTag(tagId, brandIds);
  if (!tag) throw tagReviewErrors.notFound();
  return tag;
};

const requireTransition = (from: TagReviewStatus, to: TagReviewStatus): void => {
  if (!canTransitionTagReview(from, to)) throw tagReviewErrors.invalidTransition();
};

const requireAppliedTransition = (applied: boolean): void => {
  if (!applied) throw tagReviewErrors.alreadyResolved();
};

const publishTagRejectionEffects = async (
  tag: TransitionableTag,
  wasApproved: boolean,
  { reason, note }: TagRejection,
): Promise<void> => {
  if (wasApproved) {
    await productService.recountWornBy(tag.productId);
  }

  await eventBus.publish(
    wasApproved ? DomainEvents.PRODUCT_TAG_REVOKED : DomainEvents.PRODUCT_TAG_REJECTED,
    {
      tagId: tag.id,
      lookId: tag.lookId,
      creatorId: tag.creatorId,
      productId: tag.productId,
      reason,
      note,
    },
  );
};

const publishTagApprovalEffects = async (
  tag: TransitionableTag,
  source: TagApprovalSource,
): Promise<void> => {
  await productService.recountWornBy(tag.productId);
  await eventBus.publish(DomainEvents.PRODUCT_TAGGED, {
    lookId: tag.lookId,
    creatorId: tag.creatorId,
    productId: tag.productId,
  });
  await eventBus.publish(DomainEvents.PRODUCT_TAG_APPROVED, {
    tagId: tag.id,
    lookId: tag.lookId,
    creatorId: tag.creatorId,
    productId: tag.productId,
    auto: source !== TagApprovalSource.BRAND,
  });
};

export const applyTagRejection = async (
  tag: TransitionableTag,
  { reason, note, reviewedById }: TagRejection & { reviewedById: string },
  recordActivity?: RecordTagActivity,
): Promise<boolean> => {
  const wasApproved = tag.reviewStatus === TagReviewStatus.APPROVED;

  const applied = await prisma.$transaction(async (tx) => {
    const transitioned = await tagReviewRepository.transitionTag(
      tag.id,
      tag.reviewStatus,
      {
        reviewStatus: TagReviewStatus.REJECTED,
        approvalSource: null,
        reviewedById,
        reviewedAt: new Date(),
        rejectionReason: reason,
        rejectionNote: note,
      },
      tx,
    );
    if (transitioned) await recordActivity?.(tx);
    return transitioned;
  });

  if (applied) await publishTagRejectionEffects(tag, wasApproved, { reason, note });
  return applied;
};

export const applyTagApproval = async (
  tag: TransitionableTag,
  { source, reviewedById }: { source: TagApprovalSource; reviewedById: string | null },
  recordActivity?: RecordTagActivity,
): Promise<boolean> => {
  const applied = await prisma.$transaction(async (tx) => {
    const transitioned = await tagReviewRepository.transitionTag(
      tag.id,
      tag.reviewStatus,
      {
        reviewStatus: TagReviewStatus.APPROVED,
        approvalSource: source,
        reviewedById,
        reviewedAt: new Date(),
        rejectionReason: null,
        rejectionNote: null,
      },
      tx,
    );
    if (transitioned) await recordActivity?.(tx);
    return transitioned;
  });

  if (applied) await publishTagApprovalEffects(tag, source);
  return applied;
};

export const tagReviewService = {
  async listQueue(userId: string, query: ListTagReviewsQuery): Promise<TagReviewQueuePage> {
    await requireBrandAccess(userId, BrandPermission.TAG_REVIEWS_MANAGE);
    const brandIds = await tagReviewRepository.listMemberBrandIds(userId);
    return tagReviewRepository.listQueue(brandIds, query);
  },

  async countPending(userId: string): Promise<{ pendingCount: number }> {
    await requireBrandAccess(userId, BrandPermission.TAG_REVIEWS_MANAGE);
    const brandIds = await tagReviewRepository.listMemberBrandIds(userId);
    return { pendingCount: await tagReviewRepository.countPending(brandIds) };
  },

  getMetrics(): Promise<TagReviewMetrics> {
    return tagReviewRepository.getMetrics();
  },

  listMetricTags(query: ListMetricTagsQuery): Promise<TagReviewMetricTagPage> {
    return tagReviewRepository.listMetricTags(query);
  },

  async approveTag(
    actor: BrandActor,
    tagId: string,
    { trustCreator }: ApproveTagBody,
  ): Promise<void> {
    const { userId } = actor;
    const tag = await requireReviewableTag(userId, tagId);
    requireTransition(tag.reviewStatus, TagReviewStatus.APPROVED);

    if (trustCreator) {
      await tagReviewRepository.trustCreator(tag.brandId, tag.creatorId, userId);
    }

    const applied = await applyTagApproval(
      tag,
      { source: TagApprovalSource.BRAND, reviewedById: userId },
      (tx) =>
        brandActivityRepository.insert(tx, {
          brandId: tag.brandId,
          actor,
          action: BrandActivityAction.TAG_APPROVED,
          target: { type: BRAND_ACTIVITY_TARGET_TYPE.TAG_REVIEW, id: tag.id },
          changes: {
            reviewStatus: { from: tag.reviewStatus, to: TagReviewStatus.APPROVED },
            ...(trustCreator ? { creatorTrusted: toAddedField(true) } : {}),
          },
        }),
    );
    requireAppliedTransition(applied);
  },

  async rejectTag(
    actor: BrandActor,
    tagId: string,
    { reason, note }: RejectTagBody,
  ): Promise<void> {
    const { userId } = actor;
    const tag = await requireReviewableTag(userId, tagId);
    requireTransition(tag.reviewStatus, TagReviewStatus.REJECTED);

    const applied = await applyTagRejection(
      tag,
      { reason, note: note ?? null, reviewedById: userId },
      (tx) =>
        brandActivityRepository.insert(tx, {
          brandId: tag.brandId,
          actor,
          action: BrandActivityAction.TAG_REJECTED,
          target: { type: BRAND_ACTIVITY_TARGET_TYPE.TAG_REVIEW, id: tag.id },
          changes: {
            reviewStatus: { from: tag.reviewStatus, to: TagReviewStatus.REJECTED },
            rejectionReason: toAddedField(reason),
          },
        }),
    );
    requireAppliedTransition(applied);
  },

  async takeDownTagAsPlatform(
    tagId: string,
    reviewedById: string,
    { reason, note }: TagRejection,
  ): Promise<boolean> {
    const tag = await tagReviewRepository.findTagForTransition(tagId);
    const canTakeDown =
      tag !== null && canTransitionTagReview(tag.reviewStatus, TagReviewStatus.REJECTED);
    return canTakeDown && applyTagRejection(tag, { reason, note, reviewedById });
  },
};

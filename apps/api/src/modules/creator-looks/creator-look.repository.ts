import { VISIBLE_PERSON_WHERE } from "#constants/person-visibility.constants.js";
import { SELLABLE_BRAND_WHERE } from "#constants/sellable-brand.constants.js";
import { prisma } from "#db/prisma.js";
import type { Prisma } from "#generated/prisma/client.js";
import {
  ContentReportReason,
  ContentReportSource,
  ContentReportTarget,
  CreatorStatus,
  LookDiscoveryStatus,
  ProductStatus,
  TagReviewStatus,
} from "#generated/prisma/enums.js";
import { buildCursorPage, decodeCursor, encodeCursor } from "#lib/pagination.utils.js";
import type { ProductWithBrand } from "#modules/products/product.types.js";
import type { DbClient } from "#types/db.types.js";

import { creatorLookCommentRepository } from "./comments/comment.repository.js";
import {
  DUPLICATE_IMAGE_MAX_HAMMING_DISTANCE,
  MAX_TAG_RE_REQUESTS,
} from "./creator-look.constants.js";
import type {
  AdminLookPage,
  CreateCreatorLookInput,
  CreatorLookEditDetail,
  CreatorLookSummary,
  CreatorLookUpdateOutcome,
  FindDuplicateLookInput,
  LookAuthorStanding,
  TaggedProductPage,
  UpdateCreatorLookInput,
} from "./creator-look.types.js";
import type { SimpleCursor } from "./creator-look.utils.js";
import { buildDuplicateImageReportNote, toEditDetail, toSummary } from "./creator-look.utils.js";
import { creatorLookEngagementRepository } from "./engagement/engagement.repository.js";
import { creatorLookFeedRepository } from "./feed/feed.repository.js";
import { creatorLookTagReviewRepository } from "./tag-review/tag-review.repository.js";
import { creatorLookHashtagTrendingRepository } from "./trending/hashtag-trending.repository.js";
import { creatorLookPostTrendingRepository } from "./trending/post-trending.repository.js";

const taggedProductsInclude = {
  taggedProducts: { include: { product: { select: { id: true, name: true, imageUrl: true } } } },
} as const;

const editDetailInclude = {
  images: { orderBy: { sortOrder: "asc" }, select: { url: true } },
  taggedProducts: {
    include: {
      product: {
        select: {
          id: true,
          name: true,
          price: true,
          imageUrl: true,
          brand: { select: { name: true } },
        },
      },
    },
  },
} as const;

const createDuplicateImageReport = async (
  tx: Prisma.TransactionClient,
  lookId: string,
  matchedLookId: string,
): Promise<void> => {
  await tx.contentReport.create({
    data: {
      targetType: ContentReportTarget.CREATOR_LOOK,
      targetId: lookId,
      reason: ContentReportReason.INTELLECTUAL_PROPERTY,
      note: buildDuplicateImageReportNote(matchedLookId),
      source: ContentReportSource.SYSTEM_DUPLICATE_IMAGE,
    },
  });
};

type ExistingLookTag = {
  productId: string;
  sizeWorn: string | null;
  reviewStatus: TagReviewStatus;
  reRequestCount: number;
};

type IncomingLookTag = UpdateCreatorLookInput["taggedProducts"][number];

const toLookImageRows = (
  imageUrls: string[],
  imageAssetIds?: (string | null)[],
  keptAssetIdByUrl: ReadonlyMap<string, string | null> = new Map(),
) =>
  imageUrls.map((url, sortOrder) => ({
    url,
    sortOrder,
    imageAssetId: imageAssetIds?.[sortOrder] ?? keptAssetIdByUrl.get(url) ?? null,
  }));

const buildTagReRequestReset = (now: Date): Prisma.CreatorLookProductUncheckedUpdateInput => ({
  reviewStatus: TagReviewStatus.PENDING,
  approvalSource: null,
  reviewedAt: null,
  reviewedById: null,
  rejectionReason: null,
  rejectionNote: null,
  reRequestCount: { increment: 1 },
  submittedAt: now,
});

const updateExistingTag = async (
  tx: Prisma.TransactionClient,
  lookId: string,
  tag: IncomingLookTag,
  current: ExistingLookTag,
  now: Date,
): Promise<{ wasReRequested: boolean }> => {
  const sizeChanged = current.sizeWorn !== tag.sizeWorn;
  const shouldReRequest =
    current.reviewStatus === TagReviewStatus.REJECTED &&
    current.reRequestCount < MAX_TAG_RE_REQUESTS;

  if (sizeChanged || shouldReRequest) {
    await tx.creatorLookProduct.update({
      where: { creatorLookId_productId: { creatorLookId: lookId, productId: tag.productId } },
      data: {
        ...(sizeChanged ? { sizeWorn: tag.sizeWorn } : {}),
        ...(shouldReRequest ? buildTagReRequestReset(now) : {}),
      },
    });
  }
  return { wasReRequested: shouldReRequest };
};

const syncTaggedProducts = async (
  tx: Prisma.TransactionClient,
  {
    lookId,
    taggedProducts,
    newTagStatuses,
    existingByProductId,
    now,
  }: {
    lookId: string;
    taggedProducts: IncomingLookTag[];
    newTagStatuses: UpdateCreatorLookInput["newTagStatuses"];
    existingByProductId: Map<string, ExistingLookTag>;
    now: Date;
  },
): Promise<{ newlyApprovedProductIds: string[]; submittedProductIds: string[] }> => {
  const newlyApprovedProductIds: string[] = [];
  const submittedProductIds: string[] = [];

  for (const tag of taggedProducts) {
    const current = existingByProductId.get(tag.productId);

    if (current) {
      const { wasReRequested } = await updateExistingTag(tx, lookId, tag, current, now);
      if (wasReRequested) submittedProductIds.push(tag.productId);
      continue;
    }

    const resolved = newTagStatuses.get(tag.productId);
    if (!resolved) continue;
    await tx.creatorLookProduct.create({
      data: {
        creatorLookId: lookId,
        productId: tag.productId,
        sizeWorn: tag.sizeWorn,
        reviewStatus: resolved.reviewStatus,
        approvalSource: resolved.approvalSource,
        taggedAs: resolved.taggedAs,
        submittedAt: now,
      },
    });
    if (resolved.reviewStatus === TagReviewStatus.APPROVED) {
      newlyApprovedProductIds.push(tag.productId);
    } else {
      submittedProductIds.push(tag.productId);
    }
  }

  return { newlyApprovedProductIds, submittedProductIds };
};

export const creatorLookRepository = {
  async findSummaryById(lookId: string): Promise<CreatorLookSummary | null> {
    const look = await prisma.creatorLook.findFirst({
      where: { id: lookId, deletedAt: null },
      include: taggedProductsInclude,
    });
    return look ? toSummary(look) : null;
  },

  async create({
    creatorId,
    outfitSource,
    imageUrls,
    imageAssetIds,
    caption,
    layout,
    category,
    discoveryStatus,
    discoveryHeldAt,
    duplicateOfLookId,
    taggedProducts,
    hashtags,
  }: CreateCreatorLookInput): Promise<CreatorLookSummary> {
    const look = await prisma.$transaction(async (tx) => {
      const created = await tx.creatorLook.create({
        data: {
          creatorId,
          sourceOutfitId: outfitSource?.outfitId,
          sourceOutfitVersion: outfitSource?.outfitVersion,
          imageUrl: imageUrls[0],
          layout,
          category,
          discoveryStatus,
          discoveryHeldAt,
          caption,
          images: { create: toLookImageRows(imageUrls, imageAssetIds) },
          taggedProducts: {
            create: taggedProducts.map(
              ({ productId, sizeWorn, reviewStatus, approvalSource, taggedAs }) => ({
                productId,
                sizeWorn,
                reviewStatus,
                approvalSource,
                taggedAs,
              }),
            ),
          },
        },
        include: taggedProductsInclude,
      });

      if (hashtags.length > 0) {
        await tx.creatorLookHashtag.createMany({
          data: hashtags.map((tag) => ({ creatorLookId: created.id, tag })),
        });
      }

      if (duplicateOfLookId) {
        await createDuplicateImageReport(tx, created.id, duplicateOfLookId);
      }

      return created;
    });

    return toSummary(look);
  },

  async findLookWithDuplicateImage({
    creatorId,
    imageAssetIds,
    since,
  }: FindDuplicateLookInput): Promise<string | null> {
    if (imageAssetIds.length === 0) return null;

    const [match] = await prisma.$queryRaw<{ lookId: string }[]>`
      SELECT look.id AS "lookId"
      FROM image_processing_assets submitted
      JOIN creator_looks look
        ON look.creator_id <> ${creatorId}::uuid
       AND look.deleted_at IS NULL
       AND look.created_at >= ${since}
      JOIN creator_look_images look_image ON look_image.creator_look_id = look.id
      JOIN image_processing_assets existing ON existing.id = look_image.image_asset_id
      WHERE submitted.id = ANY(${imageAssetIds}::uuid[])
        AND submitted.perceptual_hash IS NOT NULL
        AND existing.perceptual_hash IS NOT NULL
        AND bit_count((submitted.perceptual_hash # existing.perceptual_hash)::bit(64)) <= ${DUPLICATE_IMAGE_MAX_HAMMING_DISTANCE}
      LIMIT 1
    `;
    return match?.lookId ?? null;
  },

  async lockForDiscoveryChange(lookId: string, tx: DbClient): Promise<void> {
    await tx.$queryRaw`SELECT id FROM creator_looks WHERE id = ${lookId}::uuid FOR UPDATE`;
  },

  async holdForReview(lookId: string, heldAt: Date, tx: DbClient): Promise<boolean> {
    const { count } = await tx.creatorLook.updateMany({
      where: {
        id: lookId,
        deletedAt: null,
        discoveryStatus: {
          in: [LookDiscoveryStatus.ELIGIBLE, LookDiscoveryStatus.HELD_NEW_ACCOUNT],
        },
      },
      data: { discoveryStatus: LookDiscoveryStatus.HELD_REVIEW, discoveryHeldAt: heldAt },
    });
    return count > 0;
  },

  async findAuthorStanding(lookId: string, tx: DbClient): Promise<LookAuthorStanding | null> {
    const look = await tx.creatorLook.findUnique({
      where: { id: lookId },
      select: {
        creator: {
          select: {
            createdAt: true,
            postingRestrictedUntil: true,
            isCreator: true,
            creatorStatus: true,
          },
        },
      },
    });
    if (!look) return null;
    const { createdAt, postingRestrictedUntil, isCreator, creatorStatus } = look.creator;
    return {
      accountCreatedAt: createdAt,
      postingRestrictedUntil,
      isApprovedMuse: isCreator && creatorStatus === CreatorStatus.APPROVED,
    };
  },

  async releaseFromReview(
    lookId: string,
    releasedStatus: LookDiscoveryStatus,
    tx: DbClient,
  ): Promise<boolean> {
    const { count } = await tx.creatorLook.updateMany({
      where: { id: lookId, deletedAt: null, discoveryStatus: LookDiscoveryStatus.HELD_REVIEW },
      data: {
        discoveryStatus: releasedStatus,
        discoveryHeldAt:
          releasedStatus === LookDiscoveryStatus.HELD_NEW_ACCOUNT ? new Date() : null,
      },
    });
    return count > 0;
  },

  async findOwnedById(lookId: string, creatorId: string): Promise<CreatorLookEditDetail | null> {
    const look = await prisma.creatorLook.findFirst({
      where: { id: lookId, creatorId, deletedAt: null },
      include: editDetailInclude,
    });
    return look ? toEditDetail(look) : null;
  },

  async update(
    lookId: string,
    {
      imageUrls,
      imageAssetIds,
      caption,
      category,
      taggedProducts,
      newTagStatuses,
      duplicateOfLookId,
      hashtags,
    }: UpdateCreatorLookInput,
  ): Promise<CreatorLookUpdateOutcome> {
    const now = new Date();

    const outcome = await prisma.$transaction(async (tx) => {
      const existingTags = await tx.creatorLookProduct.findMany({
        where: { creatorLookId: lookId },
        select: { productId: true, sizeWorn: true, reviewStatus: true, reRequestCount: true },
      });
      const incomingProductIds = new Set(taggedProducts.map((tag) => tag.productId));

      const removedProductIds = existingTags
        .filter((tag) => !incomingProductIds.has(tag.productId))
        .map((tag) => tag.productId);
      if (removedProductIds.length > 0) {
        await tx.creatorLookProduct.deleteMany({
          where: { creatorLookId: lookId, productId: { in: removedProductIds } },
        });
      }

      const { newlyApprovedProductIds, submittedProductIds } = await syncTaggedProducts(tx, {
        lookId,
        taggedProducts,
        newTagStatuses,
        existingByProductId: new Map(existingTags.map((tag) => [tag.productId, tag])),
        now,
      });

      await tx.creatorLookHashtag.deleteMany({ where: { creatorLookId: lookId } });
      const previousImages = await tx.creatorLookImage.findMany({
        where: { creatorLookId: lookId },
        select: { url: true, imageAssetId: true },
      });
      const keptAssetIdByUrl = new Map(
        previousImages.map(({ url, imageAssetId }) => [url, imageAssetId]),
      );
      await tx.creatorLookImage.deleteMany({ where: { creatorLookId: lookId } });

      const updated = await tx.creatorLook.update({
        where: { id: lookId },
        data: {
          imageUrl: imageUrls[0],
          caption,
          category,
          images: { create: toLookImageRows(imageUrls, imageAssetIds, keptAssetIdByUrl) },
        },
        include: taggedProductsInclude,
      });

      if (hashtags.length > 0) {
        await tx.creatorLookHashtag.createMany({
          data: hashtags.map((tag) => ({ creatorLookId: lookId, tag })),
        });
      }

      if (duplicateOfLookId) {
        await creatorLookRepository.lockForDiscoveryChange(lookId, tx);
        const wasHeld = await creatorLookRepository.holdForReview(lookId, now, tx);
        if (wasHeld) await createDuplicateImageReport(tx, lookId, duplicateOfLookId);
      }

      return { updated, newlyApprovedProductIds, submittedProductIds, removedProductIds };
    });

    return {
      summary: toSummary(outcome.updated),
      newlyApprovedProductIds: outcome.newlyApprovedProductIds,
      submittedProductIds: outcome.submittedProductIds,
      removedProductIds: outcome.removedProductIds,
    };
  },

  async softDelete(lookId: string, client: DbClient = prisma): Promise<void> {
    await client.creatorLook.update({ where: { id: lookId }, data: { deletedAt: new Date() } });
  },

  async findActiveByIdForRemoval(
    lookId: string,
    client: DbClient = prisma,
  ): Promise<{ creatorId: string; taggedProducts: { productId: string }[] } | null> {
    return client.creatorLook.findFirst({
      where: { id: lookId, deletedAt: null },
      select: {
        creatorId: true,
        taggedProducts: { select: { productId: true } },
      },
    });
  },

  async adminListLooks({
    q,
    cursor,
    limit,
    discoveryStatus,
  }: {
    q?: string;
    cursor?: string;
    limit: number;
    discoveryStatus?: LookDiscoveryStatus;
  }): Promise<AdminLookPage> {
    const decoded = decodeCursor<SimpleCursor>(cursor);
    const cursorWhere: Prisma.CreatorLookWhereInput = decoded
      ? {
          OR: [
            { createdAt: { lt: new Date(decoded.c) } },
            { AND: [{ createdAt: new Date(decoded.c) }, { id: { lt: decoded.i } }] },
          ],
        }
      : {};
    const searchWhere: Prisma.CreatorLookWhereInput = q
      ? {
          OR: [
            { caption: { contains: q, mode: "insensitive" } },
            { creator: { handle: { contains: q, mode: "insensitive" } } },
            { creator: { name: { contains: q, mode: "insensitive" } } },
          ],
        }
      : {};

    const rows = await prisma.creatorLook.findMany({
      where: { AND: [{ deletedAt: null }, searchWhere, cursorWhere, { discoveryStatus }] },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: limit + 1,
      include: {
        creator: { select: { id: true, name: true, handle: true, contentFlagCount: true } },
      },
    });

    const { items: pageRows, nextCursor } = buildCursorPage(rows, limit, (row) =>
      encodeCursor<SimpleCursor>({ c: row.createdAt.toISOString(), i: row.id }),
    );

    return {
      items: pageRows.map((row) => ({
        id: row.id,
        imageUrl: row.imageUrl,
        layout: row.layout,
        category: row.category,
        discoveryStatus: row.discoveryStatus,
        caption: row.caption,
        creator: row.creator,
        likeCount: row.likeCount,
        commentCount: row.commentCount,
        saveCount: row.saveCount,
        createdAt: row.createdAt,
      })),
      nextCursor,
    };
  },

  async countPostedSince(creatorId: string, since: Date): Promise<number> {
    return prisma.creatorLook.count({ where: { creatorId, createdAt: { gte: since } } });
  },

  async countByCreatorId(creatorId: string): Promise<number> {
    return prisma.creatorLook.count({ where: { creatorId, deletedAt: null } });
  },

  async listTaggedProductsByCreatorId(
    creatorId: string,
    params: { cursor?: string; limit: number },
  ): Promise<TaggedProductPage<ProductWithBrand>> {
    const rows = await prisma.creatorLookProduct.findMany({
      where: {
        reviewStatus: TagReviewStatus.APPROVED,
        product: { status: ProductStatus.APPROVED, brand: SELLABLE_BRAND_WHERE },
        creatorLook: { creatorId, deletedAt: null },
      },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      distinct: ["productId"],
      take: params.limit + 1,
      ...(params.cursor ? { cursor: { id: params.cursor }, skip: 1 } : {}),
      include: {
        product: {
          include: {
            brand: { select: { name: true } },
            categories: { select: { slug: true, name: true } },
            productType: { select: { slug: true, label: true } },
          },
        },
      },
    });

    const { items: pageRows, nextCursor } = buildCursorPage(rows, params.limit, (row) => row.id);

    return { products: pageRows.map((row) => row.product), nextCursor };
  },

  async setDiscoveryStatus(
    id: string,
    discoveryStatus: LookDiscoveryStatus,
    discoveryHeldAt: Date | null,
  ): Promise<{ creatorId: string; previousDiscoveryStatus: LookDiscoveryStatus } | null> {
    const existing = await prisma.creatorLook.findFirst({
      where: { id, deletedAt: null },
      select: { creatorId: true, discoveryStatus: true },
    });
    if (!existing) return null;

    await prisma.creatorLook.update({ where: { id }, data: { discoveryStatus, discoveryHeldAt } });
    return {
      creatorId: existing.creatorId,
      previousDiscoveryStatus: existing.discoveryStatus,
    };
  },

  async findActiveById(
    id: string,
  ): Promise<{ id: string; creatorId: string; likeCount: number } | null> {
    return prisma.creatorLook.findFirst({
      where: { id, deletedAt: null, creator: VISIBLE_PERSON_WHERE },
      select: { id: true, creatorId: true, likeCount: true },
    });
  },

  ...creatorLookTagReviewRepository,

  ...creatorLookFeedRepository,

  ...creatorLookPostTrendingRepository,

  ...creatorLookHashtagTrendingRepository,

  ...creatorLookCommentRepository,

  ...creatorLookEngagementRepository,
};

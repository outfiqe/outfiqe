import { POST_LAYOUT_ASPECT } from "@outfiqe/utils";
import { millisecondsInDay } from "date-fns/constants";

import type { LookCategory, PostLayout, TagRejectionReason } from "#generated/prisma/enums.js";
import { LookDiscoveryStatus, TagReviewStatus } from "#generated/prisma/enums.js";

import {
  MAX_TAG_RE_REQUESTS,
  MEMBER_POSTS_PER_WINDOW,
  MUSE_POSTS_PER_WINDOW,
  NEW_ACCOUNT_AGE_DAYS,
  NEW_ACCOUNT_POSTS_PER_WINDOW,
  PHOTO_SHAPE_TOLERANCE,
} from "./creator-look.constants.js";
import type {
  CreatorLookEditDetail,
  CreatorLookFeedPost,
  CreatorLookSummary,
  PostSuggestion,
} from "./creator-look.types.js";

export const toSuggestion = ({
  id,
  imageUrl,
  caption,
  creator,
}: CreatorLookFeedPost): PostSuggestion => ({
  id,
  imageUrl,
  caption,
  creator: { name: creator.name, handle: creator.handle },
});

export const toSummary = ({
  id,
  creatorId,
  imageUrl,
  layout,
  category,
  discoveryStatus,
  caption,
  createdAt,
  taggedProducts,
}: {
  id: string;
  creatorId: string;
  imageUrl: string;
  layout: PostLayout;
  category: LookCategory;
  discoveryStatus: LookDiscoveryStatus;
  caption: string | null;
  createdAt: Date;
} & {
  taggedProducts: { product: { id: string; name: string; imageUrl: string | null } }[];
}): CreatorLookSummary => ({
  id,
  creatorId,
  imageUrl,
  layout,
  category,
  discoveryStatus,
  caption,
  createdAt,
  taggedProducts: taggedProducts.map((tagged) => tagged.product),
});

export const toEditDetail = ({
  id,
  imageUrl,
  images,
  layout,
  category,
  discoveryStatus,
  caption,
  taggedProducts,
}: {
  id: string;
  imageUrl: string;
  images: { url: string }[];
  layout: PostLayout;
  category: LookCategory;
  discoveryStatus: LookDiscoveryStatus;
  caption: string | null;
  taggedProducts: {
    productId: string;
    sizeWorn: string | null;
    reviewStatus: TagReviewStatus;
    rejectionReason: TagRejectionReason | null;
    rejectionNote: string | null;
    reRequestCount: number;
    product: {
      id: string;
      name: string;
      price: number;
      imageUrl: string | null;
      brand: { name: string };
    };
  }[];
}): CreatorLookEditDetail => ({
  id,
  imageUrls: images.length > 0 ? images.map((image) => image.url) : [imageUrl],
  layout,
  category,
  discoveryStatus,
  caption,
  taggedProducts: taggedProducts.map(
    ({
      productId,
      sizeWorn,
      reviewStatus,
      rejectionReason,
      rejectionNote,
      reRequestCount,
      product,
    }) => ({
      productId,
      sizeWorn: sizeWorn ?? "",
      reviewStatus,
      rejectionReason,
      rejectionNote,
      canReRequest:
        reviewStatus === TagReviewStatus.REJECTED && reRequestCount < MAX_TAG_RE_REQUESTS,
      product: {
        id: product.id,
        name: product.name,
        brand: product.brand.name,
        price: product.price,
        imageUrl: product.imageUrl,
      },
    }),
  ),
});

export type LookPhotoInput = { url: string; imageAssetId: string | null };

export const listNewPhotos = (
  imageUrls: string[],
  imageAssetIds: (string | null)[] | undefined,
  existingImageUrls: ReadonlySet<string>,
): LookPhotoInput[] =>
  imageUrls
    .map((url, position) => ({ url, imageAssetId: imageAssetIds?.[position] ?? null }))
    .filter(({ url }) => !existingImageUrls.has(url));

export const isPhotoShapeMatchingLayout = (
  { width, height }: { width: number | null; height: number | null },
  layout: PostLayout,
): boolean => {
  if (!width || !height) return false;
  const layoutAspect = POST_LAYOUT_ASPECT[layout];
  const relativeDifference = Math.abs(width / height - layoutAspect) / layoutAspect;
  return relativeDifference <= PHOTO_SHAPE_TOLERANCE;
};

type PosterStanding = {
  isApprovedMuse: boolean;
  accountCreatedAt: Date;
  now: Date;
};

const isNewAccount = ({
  accountCreatedAt,
  now,
}: Pick<PosterStanding, "accountCreatedAt" | "now">) =>
  now.getTime() - accountCreatedAt.getTime() < NEW_ACCOUNT_AGE_DAYS * millisecondsInDay;

export const resolvePostsPerWindowQuota = (standing: PosterStanding): number => {
  if (standing.isApprovedMuse) return MUSE_POSTS_PER_WINDOW;
  return isNewAccount(standing) ? NEW_ACCOUNT_POSTS_PER_WINDOW : MEMBER_POSTS_PER_WINDOW;
};

export const resolveInitialDiscoveryStatus = ({
  postingRestrictedUntil,
  ...standing
}: PosterStanding & { postingRestrictedUntil: Date | null }): LookDiscoveryStatus => {
  if (standing.isApprovedMuse) return LookDiscoveryStatus.ELIGIBLE;
  const isPostingRestricted =
    postingRestrictedUntil !== null && postingRestrictedUntil.getTime() > standing.now.getTime();
  return isNewAccount(standing) || isPostingRestricted
    ? LookDiscoveryStatus.HELD_NEW_ACCOUNT
    : LookDiscoveryStatus.ELIGIBLE;
};

export type SimpleCursor = { c: string; i: string };
export type TrendingSnapshotCursor = { sessionId: string; offset: number };
export type FeaturedLookCursor = { e: number; i: string };
export type SearchLooksCursor = { offset: number };

export const buildDuplicateImageReportNote = (matchedLookId: string): string =>
  `Automatic check: an image matches one in look ${matchedLookId} posted by another account.`;

import type { ResponsiveImage } from "@outfiqe/types";

import type { AccountStatus } from "#generated/prisma/enums.js";
import type { ImageAssetForResponsiveImage } from "#lib/responsive-image.utils.js";

import type { REVIEW_SORT_VALUES } from "./product-review.constants.js";

export type ReviewSort = (typeof REVIEW_SORT_VALUES)[number];

export type ReviewAuthor = {
  id: string | null;
  name: string;
  handle: string | null;
  avatarUrl: string | null;
};

type ReviewAuthorRow = {
  id: string;
  name: string;
  handle: string;
  avatarUrl: string | null;
  accountStatus: AccountStatus;
};

export type ProductReviewRow = {
  id: string;
  productId: string;
  rating: number;
  title: string | null;
  body: string;
  helpfulCount: number;
  createdAt: Date;
  updatedAt: Date;
  user: ReviewAuthorRow;
  images: { url: string; imageAsset: ImageAssetForResponsiveImage | null }[];
};

export type ProductReviewRecord = {
  id: string;
  productId: string;
  rating: number;
  title: string | null;
  body: string;
  helpfulCount: number;
  createdAt: Date;
  updatedAt: Date;
  author: ReviewAuthor;
  images: ResponsiveImage[];
  hasVotedHelpful: boolean;
};

export type ProductReviewPage = {
  reviews: ProductReviewRecord[];
  nextCursor: string | null;
};

export type ListProductReviewsParams = {
  rating?: number;
  sort: ReviewSort;
  cursor?: string;
  limit: number;
};

export type CreateProductReviewInput = {
  productId: string;
  userId: string;
  rating: number;
  title?: string;
  body: string;
  imageUrls: string[];
  imageAssetIds?: (string | null)[];
};

export type UpdateProductReviewInput = {
  rating: number;
  title?: string;
  body: string;
  imageUrls?: string[];
  imageAssetIds?: (string | null)[];
};

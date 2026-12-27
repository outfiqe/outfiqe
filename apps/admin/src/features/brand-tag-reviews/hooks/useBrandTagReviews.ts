import { useInfiniteCursorPage } from "@outfiqe/hooks";
import { useQuery } from "@tanstack/react-query";

import { brandTagReviewsApi } from "../api/brandTagReviewsApi";
import type { TagAuthorKind, TagReviewStatus } from "../api/brandTagReviewsSchemas";

export const BRAND_TAG_REVIEWS_QUERY_KEY = ["brand-tag-reviews"] as const;
export const BRAND_TAG_REVIEWS_PENDING_COUNT_QUERY_KEY = [
  "brand-tag-reviews-pending-count",
] as const;

export const useBrandTagReviews = (status: TagReviewStatus, taggedAs?: TagAuthorKind) =>
  useInfiniteCursorPage([...BRAND_TAG_REVIEWS_QUERY_KEY, status, taggedAs ?? "ALL"], (cursor) =>
    brandTagReviewsApi.list(status, taggedAs, cursor),
  );

export const useBrandTagReviewsPendingCount = () =>
  useQuery({
    queryKey: BRAND_TAG_REVIEWS_PENDING_COUNT_QUERY_KEY,
    queryFn: () => brandTagReviewsApi.pendingCount(),
  });

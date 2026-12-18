import { useInfiniteCursorPage } from "@outfiqe/hooks";
import { useQuery } from "@tanstack/react-query";

import { brandTagReviewsApi } from "../api/brandTagReviewsApi";
import type { TagReviewStatus } from "../api/brandTagReviewsSchemas";

export const BRAND_TAG_REVIEWS_QUERY_KEY = ["brand-tag-reviews"] as const;
export const BRAND_TAG_REVIEWS_PENDING_COUNT_QUERY_KEY = [
  "brand-tag-reviews-pending-count",
] as const;

export const useBrandTagReviews = (status: TagReviewStatus) =>
  useInfiniteCursorPage([...BRAND_TAG_REVIEWS_QUERY_KEY, status], (cursor) =>
    brandTagReviewsApi.list(status, cursor),
  );

export const useBrandTagReviewsPendingCount = () =>
  useQuery({
    queryKey: BRAND_TAG_REVIEWS_PENDING_COUNT_QUERY_KEY,
    queryFn: () => brandTagReviewsApi.pendingCount(),
  });

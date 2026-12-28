import { useApiMutation } from "@outfiqe/hooks";

import { brandTagReviewsApi } from "../api/brandTagReviewsApi";
import type { RejectTagInput } from "../api/brandTagReviewsSchemas";
import {
  BRAND_TAG_REVIEWS_PENDING_COUNT_QUERY_KEY,
  BRAND_TAG_REVIEWS_QUERY_KEY,
} from "./useBrandTagReviews";

const refreshedKeys = [BRAND_TAG_REVIEWS_QUERY_KEY, BRAND_TAG_REVIEWS_PENDING_COUNT_QUERY_KEY];

type ApproveTagVariables = { tagId: string; trustCreator: boolean };
type RejectTagVariables = { tagId: string; input: RejectTagInput; isRemovingLiveTag: boolean };

export const useApproveBrandTag = () =>
  useApiMutation({
    mutationFn: ({ tagId, trustCreator }: ApproveTagVariables) =>
      brandTagReviewsApi.approve(tagId, trustCreator),
    invalidateKeys: refreshedKeys,
    successMessage: (_unused, { trustCreator }) =>
      trustCreator ? "Tag approved. This person's future tags skip the queue." : "Tag approved",
  });

export const useRejectBrandTag = () =>
  useApiMutation({
    mutationFn: ({ tagId, input }: RejectTagVariables) => brandTagReviewsApi.reject(tagId, input),
    invalidateKeys: refreshedKeys,
    successMessage: (_unused, { isRemovingLiveTag }) =>
      isRemovingLiveTag ? "Tag removed" : "Tag declined",
  });

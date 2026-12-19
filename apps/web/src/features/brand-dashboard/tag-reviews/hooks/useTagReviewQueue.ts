"use client";

import { useInfiniteCursorPage } from "@outfiqe/hooks";

import { useAuth } from "@/features/auth";

import { tagReviewApi } from "../api/tagReviewApi";
import type { TagAuthorKindValue, TagReviewStatusValue } from "../api/tagReviewSchemas";

export const TAG_REVIEW_QUEUE_KEY = "brand-tag-reviews";

export const useTagReviewQueue = (status: TagReviewStatusValue, taggedAs?: TagAuthorKindValue) => {
  const { isAuthenticated } = useAuth();

  return useInfiniteCursorPage(
    [TAG_REVIEW_QUEUE_KEY, status, taggedAs ?? null],
    (cursor) => tagReviewApi.listQueue(status, taggedAs, cursor),
    isAuthenticated,
  );
};

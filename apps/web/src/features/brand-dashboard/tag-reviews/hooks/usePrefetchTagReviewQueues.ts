"use client";

import { getNextCursorPageParam } from "@outfiqe/utils";
import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect } from "react";

import { useAuth } from "@/features/auth";

import { tagReviewApi } from "../api/tagReviewApi";
import type { TagAuthorKindValue, TagReviewStatusValue } from "../api/tagReviewSchemas";
import { TAG_REVIEW_QUEUE_TABS } from "../constants/tagReview.constants";
import { TAG_REVIEW_QUEUE_KEY } from "./useTagReviewQueue";

export const usePrefetchTagReviewQueue = () => {
  const queryClient = useQueryClient();
  const { isAuthenticated } = useAuth();

  return useCallback(
    (status: TagReviewStatusValue, taggedAs?: TagAuthorKindValue) => {
      if (!isAuthenticated) return;
      void queryClient.prefetchInfiniteQuery({
        queryKey: [TAG_REVIEW_QUEUE_KEY, status, taggedAs ?? null],
        queryFn: ({ pageParam }) => tagReviewApi.listQueue(status, taggedAs, pageParam),
        initialPageParam: undefined as string | undefined,
        getNextPageParam: getNextCursorPageParam,
      });
    },
    [queryClient, isAuthenticated],
  );
};

export const usePrefetchOtherTagReviewQueues = (
  activeStatus: TagReviewStatusValue,
  taggedAs: TagAuthorKindValue | undefined,
  isActiveQueueLoaded: boolean,
) => {
  const prefetchQueue = usePrefetchTagReviewQueue();

  useEffect(() => {
    if (!isActiveQueueLoaded) return;
    TAG_REVIEW_QUEUE_TABS.forEach(({ status }) => {
      if (status !== activeStatus) prefetchQueue(status, taggedAs);
    });
  }, [activeStatus, taggedAs, isActiveQueueLoaded, prefetchQueue]);
};

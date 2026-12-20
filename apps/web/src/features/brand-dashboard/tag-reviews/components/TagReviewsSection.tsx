"use client";

import {
  Button,
  SegmentedControl,
  Skeleton,
  Tabs,
  TabsList,
  TabsTrigger,
  toast,
} from "@outfiqe/design-system";
import { useSearchParams } from "next/navigation";
import { useState } from "react";

import { cn } from "@/shared/lib/cn";
import { getErrorMessage } from "@/shared/lib/errorMessages";
import { replaceUrlSearchParams } from "@/shared/lib/replaceUrlSearchParams";

import type { RejectTagInput, TagReviewQueueItem } from "../api/tagReviewSchemas";
import {
  TAG_AUTHOR_FILTER_ALL,
  TAG_AUTHOR_FILTERS,
  TAG_REVIEW_QUERY_PARAM,
  TAG_REVIEW_QUEUE_TABS,
  type TagAuthorFilterValue,
} from "../constants/tagReview.constants";
import {
  usePrefetchOtherTagReviewQueues,
  usePrefetchTagReviewQueue,
} from "../hooks/usePrefetchTagReviewQueues";
import { useReviewTagActions } from "../hooks/useReviewTagActions";
import { useTagReviewPendingCount } from "../hooks/useTagReviewPendingCount";
import { useTagReviewQueue } from "../hooks/useTagReviewQueue";
import { RejectTagModal } from "./RejectTagModal";
import { TagReviewCard } from "./TagReviewCard";

const EMPTY_COPY: Record<string, string> = {
  PENDING: "No tags waiting for review. New tags on your products will show up here.",
  APPROVED: "No approved tags yet.",
  REJECTED: "You haven't declined any tags.",
};

const EMPTY_COPY_BY_AUTHOR: Record<string, Record<string, string>> = {
  MEMBER: {
    PENDING: "No member tags waiting for review.",
    APPROVED: "No approved member tags yet.",
    REJECTED: "You haven't declined any member tags.",
  },
  MUSE: {
    PENDING: "No muse tags waiting for review.",
    APPROVED: "No approved muse tags yet.",
    REJECTED: "You haven't declined any muse tags.",
  },
};

const DEFAULT_TAB = TAG_REVIEW_QUEUE_TABS[0]!.status;

const TabRefreshHint = ({ isRefreshing }: { isRefreshing: boolean }) => (
  <span
    aria-hidden
    className={cn(
      "ml-1.5 inline-block size-1.5 rounded-full bg-current transition-opacity duration-150",
      isRefreshing ? "opacity-70 motion-safe:animate-pulse" : "opacity-0",
    )}
  />
);

export const TagReviewsSection = () => {
  const searchParams = useSearchParams();
  const initialTab =
    TAG_REVIEW_QUEUE_TABS.find(
      ({ status }) => status === searchParams.get(TAG_REVIEW_QUERY_PARAM.STATUS),
    )?.status ?? DEFAULT_TAB;
  const [tab, setTab] = useState(initialTab);
  const selectTab = (nextTab: typeof tab) => {
    setTab(nextTab);
    replaceUrlSearchParams((params) => params.set(TAG_REVIEW_QUERY_PARAM.STATUS, nextTab));
  };

  const initialAuthorFilter =
    TAG_AUTHOR_FILTERS.find(
      ({ value }) => value === searchParams.get(TAG_REVIEW_QUERY_PARAM.TAGGED_AS),
    )?.value ?? TAG_AUTHOR_FILTER_ALL;
  const [authorFilter, setAuthorFilter] = useState<TagAuthorFilterValue>(initialAuthorFilter);
  const selectAuthorFilter = (nextFilter: TagAuthorFilterValue) => {
    setAuthorFilter(nextFilter);
    replaceUrlSearchParams((params) => {
      if (nextFilter === TAG_AUTHOR_FILTER_ALL) params.delete(TAG_REVIEW_QUERY_PARAM.TAGGED_AS);
      else params.set(TAG_REVIEW_QUERY_PARAM.TAGGED_AS, nextFilter);
    });
  };
  const taggedAs = authorFilter === TAG_AUTHOR_FILTER_ALL ? undefined : authorFilter;

  const [rejectingItem, setRejectingItem] = useState<TagReviewQueueItem | null>(null);

  const pendingCount = useTagReviewPendingCount();
  const queue = useTagReviewQueue(tab, taggedAs);
  const prefetchQueue = usePrefetchTagReviewQueue();
  usePrefetchOtherTagReviewQueues(tab, taggedAs, queue.isSuccess);
  const isRefreshingCachedTab = queue.isFetching && !queue.isPending && !queue.isFetchingNextPage;
  const { approve, reject } = useReviewTagActions();

  const pendingTotal = pendingCount.data?.pendingCount ?? 0;
  const pendingByAuthor = pendingCount.data?.pendingByTaggedAs;
  const authorFilterOptions = TAG_AUTHOR_FILTERS.map(({ value, label }) => {
    const count = value === TAG_AUTHOR_FILTER_ALL ? pendingTotal : (pendingByAuthor?.[value] ?? 0);
    return { value, label: tab === "PENDING" ? `${label} (${count})` : label };
  });

  const tagReviews = queue.data?.pages.flatMap((page) => page.items) ?? [];
  const busyTagId = approve.isPending
    ? approve.variables?.tagId
    : reject.isPending
      ? reject.variables?.tagId
      : undefined;

  const approveTag = (tagReview: TagReviewQueueItem, trustCreator: boolean) => {
    approve.mutate(
      { tagId: tagReview.id, trustCreator },
      {
        onSuccess: () =>
          toast.success(
            trustCreator ? `Approved — ${tagReview.creator.name} is now trusted` : "Tag approved",
          ),
        onError: (error) => toast.error(getErrorMessage(error)),
      },
    );
  };

  const rejectTag = (input: RejectTagInput) => {
    if (!rejectingItem) return;
    const wasLive = rejectingItem.reviewStatus === "APPROVED";
    reject.mutate(
      { tagId: rejectingItem.id, input },
      {
        onSuccess: () => {
          toast.success(wasLive ? "Tag removed" : "Tag declined");
          setRejectingItem(null);
        },
        onError: (error) => toast.error(getErrorMessage(error)),
      },
    );
  };

  return (
    <div>
      <div>
        <h1 className="font-display text-2xl font-bold text-foreground">Tag reviews</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Muses and members can tag your products in their looks. Tags can wait for your approval —
          {pendingTotal ? ` ${pendingTotal} waiting now.` : " nothing waiting right now."}
        </p>
      </div>

      <Tabs value={tab} onValueChange={(value) => selectTab(value as typeof tab)} className="mt-5">
        <TabsList>
          {TAG_REVIEW_QUEUE_TABS.map(({ status, label }) => (
            <TabsTrigger
              key={status}
              value={status}
              onPointerEnter={() => prefetchQueue(status)}
              onFocus={() => prefetchQueue(status)}
            >
              {label}
              {status === "PENDING" && pendingTotal ? ` (${pendingTotal})` : ""}
              {status === tab && <TabRefreshHint isRefreshing={isRefreshingCachedTab} />}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>

      <SegmentedControl
        legend="Tagged by"
        className="mt-4"
        options={authorFilterOptions}
        value={authorFilter}
        onChange={selectAuthorFilter}
      />

      {queue.isPending && (
        <div className="mt-5 space-y-3" role="status" aria-label="Loading tags">
          {Array.from({ length: 3 }).map((_, index) => (
            <Skeleton key={index} className="h-28 w-full rounded-2xl" />
          ))}
        </div>
      )}

      {queue.isError && (
        <div className="mt-5 rounded-2xl border border-dashed border-border p-8 text-center">
          <p className="text-sm text-muted-foreground">
            Couldn&apos;t load the review queue. {getErrorMessage(queue.error)}
          </p>
          <Button variant="outline" size="sm" className="mt-3" onClick={() => void queue.refetch()}>
            Try again
          </Button>
        </div>
      )}

      {!queue.isPending && !queue.isError && tagReviews.length === 0 && (
        <div className="mt-5 rounded-2xl border border-dashed border-border p-10 text-center">
          <p className="text-sm text-muted-foreground">
            {(taggedAs ? EMPTY_COPY_BY_AUTHOR[taggedAs]?.[tab] : EMPTY_COPY[tab]) ??
              EMPTY_COPY[tab]}
          </p>
        </div>
      )}

      {tagReviews.length > 0 && (
        <div className="mt-5 space-y-3">
          {tagReviews.map((tagReview) => (
            <TagReviewCard
              key={tagReview.id}
              item={tagReview}
              isBusy={busyTagId === tagReview.id}
              onApprove={(trustCreator) => approveTag(tagReview, trustCreator)}
              onReject={() => setRejectingItem(tagReview)}
            />
          ))}
        </div>
      )}

      {queue.hasNextPage && (
        <div className="mt-5 flex justify-center">
          <Button
            variant="outline"
            onClick={() => void queue.fetchNextPage()}
            isLoading={queue.isFetchingNextPage}
          >
            Load more
          </Button>
        </div>
      )}

      {rejectingItem && (
        <RejectTagModal
          item={rejectingItem}
          isSubmitting={reject.isPending}
          submitError={reject.isError ? reject.error : null}
          onClose={() => setRejectingItem(null)}
          onSubmit={rejectTag}
        />
      )}
    </div>
  );
};

"use client";

import {
  BrandRejectTagModal,
  type BrandTagAuthorFilter,
  BrandTagReviewCard,
  BrandTagReviewFilters,
  type BrandTagStatusTab,
  TAG_AUTHOR_FILTER_ALL,
  TAG_AUTHOR_FILTERS,
  TAG_REVIEW_EMPTY_COPY,
  TAG_REVIEW_TABS,
} from "@outfiqe/components";
import { Button, Skeleton, toast } from "@outfiqe/design-system";
import { useSearchParams } from "next/navigation";
import { useState } from "react";

import { brandPlatformComponents } from "@/shared/components/brandPlatformComponents";
import { cn } from "@/shared/lib/cn";
import { getErrorMessage } from "@/shared/lib/errorMessages";
import { replaceUrlSearchParams } from "@/shared/lib/replaceUrlSearchParams";

import {
  type RejectTagInput,
  type TagReviewQueueItem,
  TagReviewStatus,
} from "../api/tagReviewSchemas";
import { TAG_REVIEW_QUERY_PARAM } from "../constants/tagReview.constants";
import {
  usePrefetchOtherTagReviewQueues,
  usePrefetchTagReviewQueue,
} from "../hooks/usePrefetchTagReviewQueues";
import { useReviewTagActions } from "../hooks/useReviewTagActions";
import { useTagReviewPendingCount } from "../hooks/useTagReviewPendingCount";
import { useTagReviewQueue } from "../hooks/useTagReviewQueue";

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
  const initialTab: BrandTagStatusTab =
    TAG_REVIEW_TABS.find(({ status }) => status === searchParams.get(TAG_REVIEW_QUERY_PARAM.STATUS))
      ?.status ?? TagReviewStatus.PENDING;
  const [tab, setTab] = useState(initialTab);
  const selectTab = (nextTab: typeof tab) => {
    setTab(nextTab);
    replaceUrlSearchParams((params) => params.set(TAG_REVIEW_QUERY_PARAM.STATUS, nextTab));
  };

  const initialAuthorFilter =
    TAG_AUTHOR_FILTERS.find(
      ({ value }) => value === searchParams.get(TAG_REVIEW_QUERY_PARAM.TAGGED_AS),
    )?.value ?? TAG_AUTHOR_FILTER_ALL;
  const [authorFilter, setAuthorFilter] = useState<BrandTagAuthorFilter>(initialAuthorFilter);
  const selectAuthorFilter = (nextFilter: BrandTagAuthorFilter) => {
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

  const openRejectModal = (tagReview: TagReviewQueueItem) => {
    reject.reset();
    setRejectingItem(tagReview);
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

      <BrandTagReviewFilters
        status={tab}
        authorFilter={authorFilter}
        pendingTotal={pendingTotal}
        pendingByAuthor={pendingByAuthor}
        onStatusChange={selectTab}
        onAuthorFilterChange={selectAuthorFilter}
        onStatusIntent={(status) => prefetchQueue(status, taggedAs)}
        selectedTabHint={<TabRefreshHint isRefreshing={isRefreshingCachedTab} />}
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
            {TAG_REVIEW_EMPTY_COPY[authorFilter][tab]}
          </p>
        </div>
      )}

      {tagReviews.length > 0 && (
        <div className="mt-5 space-y-3">
          {tagReviews.map((tagReview) => (
            <BrandTagReviewCard
              key={tagReview.id}
              {...brandPlatformComponents}
              tagReview={tagReview}
              creatorHref={`/creator/${tagReview.creator.handle}`}
              lookHref={`/creator/${tagReview.creator.handle}?look=${tagReview.lookId}`}
              isBusy={busyTagId === tagReview.id}
              onApprove={(trustCreator) => approveTag(tagReview, trustCreator)}
              onReject={() => openRejectModal(tagReview)}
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
        <BrandRejectTagModal
          key={rejectingItem.id}
          tagReview={rejectingItem}
          isPending={reject.isPending}
          errorMessage={reject.isError ? getErrorMessage(reject.error) : null}
          onClose={() => setRejectingItem(null)}
          onSubmit={rejectTag}
        />
      )}
    </div>
  );
};

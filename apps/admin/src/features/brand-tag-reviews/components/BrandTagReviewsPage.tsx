import {
  BrandRejectTagModal,
  type BrandTagAuthorFilter,
  BrandTagReviewCard,
  BrandTagReviewFilters,
  TAG_AUTHOR_FILTER_ALL,
  TAG_REVIEW_EMPTY_COPY,
} from "@outfiqe/components";
import { Button, FormBanner, Skeleton } from "@outfiqe/design-system";
import { useState } from "react";

import { brandPlatformComponents } from "@/components/brandPlatformComponents";
import { BrandPermissionGate } from "@/features/brand-workspace/components/BrandPermissionGate";
import { BRAND_PERMISSION } from "@/features/brand-workspace/constants/brandPermission.constants";
import { getBrandActionErrorMessage } from "@/features/brand-workspace/utils/brandErrorMessage.utils";
import { CrmPageHeader } from "@/features/crm/components/CrmPageHeader";
import { getErrorMessage } from "@/lib/errorMessages";
import { buildPublicCreatorUrl, buildPublicLookUrl } from "@/lib/mainSiteUrl";

import {
  type BrandTagReview,
  type RejectTagInput,
  TAG_REVIEW_STATUS,
  type TagReviewStatus,
} from "../api/brandTagReviewsSchemas";
import { useApproveBrandTag, useRejectBrandTag } from "../hooks/useBrandTagReviewActions";
import { useBrandTagReviews, useBrandTagReviewsPendingCount } from "../hooks/useBrandTagReviews";

const ROW_SKELETON_COUNT = 3;
const NOTHING_PENDING = 0;

const BrandTagReviewsPageContent = () => {
  const [status, setStatus] = useState<TagReviewStatus>(TAG_REVIEW_STATUS.PENDING);
  const [authorFilter, setAuthorFilter] = useState<BrandTagAuthorFilter>(TAG_AUTHOR_FILTER_ALL);
  const [rejectingTag, setRejectingTag] = useState<BrandTagReview | null>(null);
  const { data, isLoading, error, hasNextPage, isFetchingNextPage, fetchNextPage } =
    useBrandTagReviews(status, authorFilter === TAG_AUTHOR_FILTER_ALL ? undefined : authorFilter);
  const { data: pendingCounts } = useBrandTagReviewsPendingCount();
  const approveTag = useApproveBrandTag();
  const rejectTag = useRejectBrandTag();
  const tagReviews = data?.pages.flatMap((page) => page.items) ?? [];
  const busyTagId = approveTag.isPending
    ? approveTag.variables.tagId
    : rejectTag.isPending
      ? rejectTag.variables.tagId
      : null;

  const submitRejection = ({ id, reviewStatus }: BrandTagReview, input: RejectTagInput) =>
    rejectTag.mutate(
      { tagId: id, input, isRemovingLiveTag: reviewStatus === TAG_REVIEW_STATUS.APPROVED },
      { onSuccess: () => setRejectingTag(null) },
    );

  return (
    <div>
      <CrmPageHeader
        title="Tag reviews"
        description="Members and muses can tag your products in their looks. A tag only goes live once you approve it."
      />

      <BrandTagReviewFilters
        status={status}
        authorFilter={authorFilter}
        pendingTotal={pendingCounts?.pendingCount ?? NOTHING_PENDING}
        pendingByAuthor={pendingCounts?.pendingByTaggedAs}
        onStatusChange={setStatus}
        onAuthorFilterChange={setAuthorFilter}
      />

      <div className="mt-5 space-y-3">
        {error && <FormBanner>{getErrorMessage(error)}</FormBanner>}
        {approveTag.isError && (
          <FormBanner>{getBrandActionErrorMessage(approveTag.error)}</FormBanner>
        )}
        {isLoading && (
          <div role="status" aria-label="Loading tags" className="space-y-3">
            {Array.from({ length: ROW_SKELETON_COUNT }, (_unused, rowIndex) => (
              <Skeleton key={rowIndex} className="h-28 w-full rounded-2xl" />
            ))}
          </div>
        )}
        {data && tagReviews.length === 0 && (
          <p className="rounded-2xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
            {TAG_REVIEW_EMPTY_COPY[authorFilter][status]}
          </p>
        )}

        {tagReviews.length > 0 && (
          <ul aria-label="Tags" className="space-y-3">
            {tagReviews.map((tagReview) => {
              const { id, lookId, creator } = tagReview;
              return (
                <li key={id}>
                  <BrandTagReviewCard
                    {...brandPlatformComponents}
                    tagReview={tagReview}
                    creatorHref={buildPublicCreatorUrl(creator.handle)}
                    lookHref={buildPublicLookUrl(creator.handle, lookId)}
                    isBusy={busyTagId === id}
                    onApprove={(trustCreator) => approveTag.mutate({ tagId: id, trustCreator })}
                    onReject={() => {
                      rejectTag.reset();
                      setRejectingTag(tagReview);
                    }}
                  />
                </li>
              );
            })}
          </ul>
        )}

        {hasNextPage && (
          <Button
            variant="outline"
            onClick={() => void fetchNextPage()}
            isLoading={isFetchingNextPage}
            className="mx-auto"
          >
            Load more
          </Button>
        )}
      </div>

      {rejectingTag && (
        <BrandRejectTagModal
          tagReview={rejectingTag}
          isPending={rejectTag.isPending}
          errorMessage={rejectTag.isError ? getBrandActionErrorMessage(rejectTag.error) : null}
          onSubmit={(input) => submitRejection(rejectingTag, input)}
          onClose={() => setRejectingTag(null)}
        />
      )}
    </div>
  );
};

export const BrandTagReviewsPage = () => (
  <BrandPermissionGate permission={BRAND_PERMISSION.TAG_REVIEWS_MANAGE}>
    <BrandTagReviewsPageContent />
  </BrandPermissionGate>
);

import { Button, FormBanner, Skeleton, Tabs, TabsList, TabsTrigger } from "@outfiqe/design-system";
import { useState } from "react";

import { BrandPermissionGate } from "@/features/brand-workspace/components/BrandPermissionGate";
import { BRAND_PERMISSION } from "@/features/brand-workspace/constants/brandPermission.constants";
import { getBrandActionErrorMessage } from "@/features/brand-workspace/utils/brandErrorMessage.utils";
import { CrmPageHeader } from "@/features/crm/components/CrmPageHeader";
import { getErrorMessage } from "@/lib/errorMessages";

import {
  type BrandTagReview,
  type RejectTagInput,
  TAG_REVIEW_STATUS,
  type TagReviewStatus,
  tagReviewStatusSchema,
} from "../api/brandTagReviewsSchemas";
import { TAG_REVIEW_EMPTY_MESSAGE, TAG_REVIEW_TABS } from "../constants/brandTagReviews.constants";
import { useApproveBrandTag, useRejectBrandTag } from "../hooks/useBrandTagReviewActions";
import { useBrandTagReviews, useBrandTagReviewsPendingCount } from "../hooks/useBrandTagReviews";
import { isLiveTag } from "../utils/brandTagReviews.utils";
import { BrandTagReviewCard } from "./BrandTagReviewCard";
import { RejectBrandTagModal } from "./RejectBrandTagModal";

const ROW_SKELETON_COUNT = 3;

const BrandTagReviewsPageContent = () => {
  const [status, setStatus] = useState<TagReviewStatus>(TAG_REVIEW_STATUS.PENDING);
  const [rejectingTag, setRejectingTag] = useState<BrandTagReview | null>(null);
  const { data, isLoading, error, hasNextPage, isFetchingNextPage, fetchNextPage } =
    useBrandTagReviews(status);
  const { data: pendingCount } = useBrandTagReviewsPendingCount();
  const approveTag = useApproveBrandTag();
  const rejectTag = useRejectBrandTag();
  const tagReviews = data?.pages.flatMap((page) => page.items) ?? [];
  const busyTagId = approveTag.isPending
    ? approveTag.variables.tagId
    : rejectTag.isPending
      ? rejectTag.variables.tagId
      : null;

  const selectTab = (value: string) => {
    const nextStatus = tagReviewStatusSchema.safeParse(value);
    if (nextStatus.success) setStatus(nextStatus.data);
  };

  const submitRejection = (tagReview: BrandTagReview, input: RejectTagInput) =>
    rejectTag.mutate(
      { tagId: tagReview.id, input, isRemovingLiveTag: isLiveTag(tagReview) },
      { onSuccess: () => setRejectingTag(null) },
    );

  return (
    <div>
      <CrmPageHeader
        title="Tag reviews"
        description="Muses can tag your products in their looks. A tag only goes live once you approve it."
      />

      <Tabs value={status} onValueChange={selectTab} className="mt-5">
        <TabsList>
          {TAG_REVIEW_TABS.map((tab) => (
            <TabsTrigger key={tab.status} value={tab.status}>
              {tab.label}
              {tab.status === TAG_REVIEW_STATUS.PENDING && pendingCount ? ` (${pendingCount})` : ""}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>

      <div className="mt-5 space-y-3">
        {error && <FormBanner>{getErrorMessage(error)}</FormBanner>}
        {approveTag.isError && (
          <FormBanner>{getBrandActionErrorMessage(approveTag.error)}</FormBanner>
        )}
        {isLoading && (
          <div role="status" aria-label="Loading tags" className="space-y-3">
            {Array.from({ length: ROW_SKELETON_COUNT }, (_unused, rowIndex) => (
              <Skeleton key={rowIndex} className="h-28 w-full rounded-xl" />
            ))}
          </div>
        )}
        {data && tagReviews.length === 0 && (
          <p className="text-sm text-muted-foreground">{TAG_REVIEW_EMPTY_MESSAGE[status]}</p>
        )}

        {tagReviews.length > 0 && (
          <ul className="space-y-3">
            {tagReviews.map((tagReview) => (
              <BrandTagReviewCard
                key={tagReview.id}
                tagReview={tagReview}
                isBusy={busyTagId === tagReview.id}
                onApprove={(trustCreator) =>
                  approveTag.mutate({ tagId: tagReview.id, trustCreator })
                }
                onReject={() => {
                  rejectTag.reset();
                  setRejectingTag(tagReview);
                }}
              />
            ))}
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
        <RejectBrandTagModal
          tagReview={rejectingTag}
          isPending={rejectTag.isPending}
          error={rejectTag.error}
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

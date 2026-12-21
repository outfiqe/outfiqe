import { Badge, Button } from "@outfiqe/design-system";
import { formatDateTime } from "@outfiqe/utils";

import { type BrandTagReview, TAG_REVIEW_STATUS } from "../api/brandTagReviewsSchemas";
import { describeApprovalSource, describeTaggedProduct } from "../utils/brandTagReviews.utils";

type BrandTagReviewCardProps = {
  tagReview: BrandTagReview;
  isBusy: boolean;
  onApprove: (trustCreator: boolean) => void;
  onReject: () => void;
};

const DESTRUCTIVE_BUTTON_CLASS_NAME =
  "border-destructive/40 text-destructive hover:bg-destructive hover:text-white";

export const BrandTagReviewCard = ({
  tagReview,
  isBusy,
  onApprove,
  onReject,
}: BrandTagReviewCardProps) => {
  const { creator, reviewStatus, lookImageUrl, submittedAt, rejectionNote } = tagReview;
  const approvalSourceLabel = describeApprovalSource(tagReview);

  return (
    <li className="flex gap-3 rounded-xl border border-border bg-card p-4">
      <img
        src={lookImageUrl}
        alt={`Look by ${creator.name}`}
        loading="lazy"
        className="size-24 shrink-0 rounded-xl bg-muted object-cover max-sm:size-20"
      />
      <div className="flex min-w-0 flex-1 flex-col gap-1.5 break-words">
        <h2 className="text-sm font-semibold text-foreground">
          {creator.name}{" "}
          <span className="font-normal text-muted-foreground">
            @{creator.handle} · <time dateTime={submittedAt}>{formatDateTime(submittedAt)}</time>
          </span>
        </h2>
        <p className="text-sm text-muted-foreground">
          Tagged{" "}
          <span className="font-medium text-foreground">{describeTaggedProduct(tagReview)}</span>
        </p>

        {(tagReview.isVerifiedBuyer || tagReview.isTrustedCreator) && (
          <div className="flex flex-wrap gap-1.5">
            {tagReview.isVerifiedBuyer && (
              <Badge tone="positive" showDot={false}>
                Bought this on Outfiqe
              </Badge>
            )}
            {tagReview.isTrustedCreator && (
              <Badge tone="neutral" showDot={false}>
                Trusted muse
              </Badge>
            )}
          </div>
        )}

        {reviewStatus === TAG_REVIEW_STATUS.REJECTED && rejectionNote && (
          <p className="text-xs text-muted-foreground">Note sent to the muse: “{rejectionNote}”</p>
        )}
        {reviewStatus === TAG_REVIEW_STATUS.APPROVED && approvalSourceLabel && (
          <p className="text-xs text-muted-foreground">{approvalSourceLabel}</p>
        )}

        {reviewStatus === TAG_REVIEW_STATUS.PENDING && (
          <div className="mt-1 flex flex-wrap gap-2">
            <Button size="sm" disabled={isBusy} onClick={() => onApprove(false)}>
              Approve
            </Button>
            <Button size="sm" variant="outline" disabled={isBusy} onClick={() => onApprove(true)}>
              Approve and trust
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={isBusy}
              onClick={onReject}
              className={DESTRUCTIVE_BUTTON_CLASS_NAME}
            >
              Decline
            </Button>
          </div>
        )}
        {reviewStatus === TAG_REVIEW_STATUS.APPROVED && (
          <div className="mt-1">
            <Button
              size="sm"
              variant="outline"
              disabled={isBusy}
              onClick={onReject}
              className={DESTRUCTIVE_BUTTON_CLASS_NAME}
            >
              Remove tag
            </Button>
          </div>
        )}
      </div>
    </li>
  );
};

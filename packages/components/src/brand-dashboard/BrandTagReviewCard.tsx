import { Badge, Button, cn } from "@outfiqe/design-system";
import { formatDateTime } from "@outfiqe/utils";
import { BadgeCheck, ShieldCheck } from "lucide-react";

import {
  RECORD_CARD_CLASS_NAME,
  RECORD_FOCUS_CLASS_NAME,
} from "../record-list/recordList.constants";
import {
  DESTRUCTIVE_OUTLINE_CLASS_NAME,
  TAG_APPROVAL_SOURCE_LABEL,
} from "./brandDashboard.constants";
import type { BrandPlatformComponents, BrandTagReviewCardReview } from "./brandDashboard.types";

const LOOK_IMAGE_SIZES = "96px";

type BrandTagReviewCardProps = BrandPlatformComponents & {
  tagReview: BrandTagReviewCardReview;
  creatorHref: string;
  lookHref: string;
  isBusy: boolean;
  onApprove: (shouldTrustCreator: boolean) => void;
  onReject: () => void;
};

export const BrandTagReviewCard = ({
  LinkComponent,
  ImageComponent,
  tagReview,
  creatorHref,
  lookHref,
  isBusy,
  onApprove,
  onReject,
}: BrandTagReviewCardProps) => {
  const {
    creator,
    product,
    sizeWorn,
    reviewStatus,
    approvalSource,
    rejectionNote,
    lookImageUrl,
    submittedAt,
    taggedAs,
    isVerifiedBuyer,
    isTrustedCreator,
  } = tagReview;

  return (
    <div className={cn(RECORD_CARD_CLASS_NAME, "flex gap-3 p-3 sm:gap-4 sm:p-4")}>
      <LinkComponent
        href={lookHref}
        className={cn(
          "relative size-20 shrink-0 cursor-pointer overflow-hidden rounded-xl bg-muted sm:size-24",
          RECORD_FOCUS_CLASS_NAME,
        )}
      >
        <ImageComponent
          src={lookImageUrl}
          alt={`Look by ${creator.name}`}
          sizes={LOOK_IMAGE_SIZES}
        />
      </LinkComponent>

      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <LinkComponent
            href={creatorHref}
            className="cursor-pointer text-sm font-semibold text-foreground hover:underline"
          >
            {creator.name}
          </LinkComponent>
          <span className="text-xs text-muted-foreground">
            @{creator.handle} · <time dateTime={submittedAt}>{formatDateTime(submittedAt)}</time>
          </span>
        </div>

        <p className="break-words text-sm text-muted-foreground">
          Tagged <span className="font-medium text-foreground">{product.name}</span>
          {sizeWorn ? ` · size ${sizeWorn}` : ""}
        </p>

        <div className="flex flex-wrap gap-1.5">
          <Badge showDot={false} variant="outline">
            {taggedAs === "MEMBER" ? "Member" : "Muse"}
          </Badge>
          {isVerifiedBuyer && (
            <Badge showDot={false} tone="success" className="gap-1">
              <BadgeCheck className="size-3" aria-hidden />
              Bought this on Outfiqe
            </Badge>
          )}
          {isTrustedCreator && (
            <Badge showDot={false} variant="outline" className="gap-1">
              <ShieldCheck className="size-3" aria-hidden />
              Trusted muse
            </Badge>
          )}
        </div>

        {reviewStatus === "REJECTED" && rejectionNote && (
          <p className="break-words text-xs text-muted-foreground">
            Your note: <span className="italic">“{rejectionNote}”</span>
          </p>
        )}
        {reviewStatus === "APPROVED" && approvalSource && (
          <p className="text-xs text-muted-foreground">
            {TAG_APPROVAL_SOURCE_LABEL[approvalSource]}
          </p>
        )}

        {reviewStatus === "PENDING" && (
          <div className="mt-1 flex flex-wrap gap-2">
            <Button size="sm" disabled={isBusy} onClick={() => onApprove(false)}>
              Approve
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={isBusy}
              onClick={() => onApprove(true)}
              title="Approve this tag and let this person's future tags skip the queue"
            >
              Approve &amp; trust
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={isBusy}
              onClick={onReject}
              className={DESTRUCTIVE_OUTLINE_CLASS_NAME}
            >
              Decline
            </Button>
          </div>
        )}
        {reviewStatus === "APPROVED" && (
          <div className="mt-1">
            <Button
              size="sm"
              variant="outline"
              disabled={isBusy}
              onClick={onReject}
              className={DESTRUCTIVE_OUTLINE_CLASS_NAME}
            >
              Remove tag
            </Button>
          </div>
        )}
      </div>
    </div>
  );
};

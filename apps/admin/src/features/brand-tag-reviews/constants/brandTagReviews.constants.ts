import {
  TAG_APPROVAL_SOURCE,
  TAG_REJECTION_REASON,
  TAG_REVIEW_STATUS,
  type TagApprovalSource,
  type TagRejectionReason,
  type TagReviewStatus,
} from "../api/brandTagReviewsSchemas";

export const REJECTION_NOTE_MAX_LENGTH = 280;

export const TAG_REVIEW_TABS: { status: TagReviewStatus; label: string }[] = [
  { status: TAG_REVIEW_STATUS.PENDING, label: "Waiting" },
  { status: TAG_REVIEW_STATUS.APPROVED, label: "Approved" },
  { status: TAG_REVIEW_STATUS.REJECTED, label: "Declined" },
];

export const TAG_REVIEW_EMPTY_MESSAGE: Record<TagReviewStatus, string> = {
  PENDING: "No tags waiting for review. New muse tags on your products will show up here.",
  APPROVED: "No approved muse tags yet.",
  REJECTED: "You haven't declined any muse tags.",
};

export const TAG_REJECTION_REASON_OPTIONS: { value: TagRejectionReason; label: string }[] = [
  { value: TAG_REJECTION_REASON.NOT_OUR_PRODUCT, label: "This isn't one of our products" },
  { value: TAG_REJECTION_REASON.COUNTERFEIT_SUSPECTED, label: "This looks like a counterfeit" },
  {
    value: TAG_REJECTION_REASON.MISREPRESENTS_PRODUCT,
    label: "The look misrepresents the product",
  },
  { value: TAG_REJECTION_REASON.POLICY_VIOLATION, label: "It breaks our tagging policy" },
  { value: TAG_REJECTION_REASON.OTHER, label: "Other (add a note)" },
];

export const TAG_APPROVAL_SOURCE_LABEL: Record<TagApprovalSource, string> = {
  [TAG_APPROVAL_SOURCE.BRAND]: "Approved by your team",
  [TAG_APPROVAL_SOURCE.POLICY_OPEN]: "Approved automatically: your policy is open to all muses",
  [TAG_APPROVAL_SOURCE.TRUSTED_CREATOR]: "Approved automatically: trusted muse",
  [TAG_APPROVAL_SOURCE.VERIFIED_BUYER]: "Approved automatically: bought on Outfiqe",
  [TAG_APPROVAL_SOURCE.SLA]: "Approved automatically: not reviewed within 7 days",
  [TAG_APPROVAL_SOURCE.GRANDFATHERED]: "Already live before tag review launched",
};

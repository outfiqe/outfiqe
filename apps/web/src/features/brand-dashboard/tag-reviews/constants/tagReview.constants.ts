import type { BrandMemberTagAccessValue } from "../../api/brandDashboardSchemas";
import type {
  BrandTagReviewPolicyValue,
  TagAuthorKindValue,
  TagRejectionReasonValue,
  TagReviewStatusValue,
} from "../api/tagReviewSchemas";

export const TAG_REVIEW_QUEUE_TABS: { status: TagReviewStatusValue; label: string }[] = [
  { status: "PENDING", label: "Waiting" },
  { status: "APPROVED", label: "Approved" },
  { status: "REJECTED", label: "Declined" },
];

export const TAG_AUTHOR_FILTER_ALL = "ALL";

export type TagAuthorFilterValue = typeof TAG_AUTHOR_FILTER_ALL | TagAuthorKindValue;

export const TAG_AUTHOR_FILTERS: { value: TagAuthorFilterValue; label: string }[] = [
  { value: TAG_AUTHOR_FILTER_ALL, label: "All" },
  { value: "MEMBER", label: "Members" },
  { value: "MUSE", label: "Muses" },
];

export const TAG_REVIEW_QUERY_PARAM = {
  STATUS: "status",
  TAGGED_AS: "by",
} as const;

export const TAG_REJECTION_REASON_OPTIONS: { value: TagRejectionReasonValue; label: string }[] = [
  { value: "NOT_OUR_PRODUCT", label: "This isn't one of our products" },
  { value: "COUNTERFEIT_SUSPECTED", label: "This looks like a counterfeit" },
  { value: "MISREPRESENTS_PRODUCT", label: "The look misrepresents the product" },
  { value: "POLICY_VIOLATION", label: "It breaks our tagging policy" },
  { value: "OTHER", label: "Other (add a note)" },
];

export const BRAND_TAG_POLICY_OPTIONS: {
  value: BrandTagReviewPolicyValue;
  label: string;
  description: string;
}[] = [
  {
    value: "TRUSTED_ONLY",
    label: "Trusted muses only",
    description:
      "Muses you've worked with before or who've bought from you get tagged automatically. Everyone else waits for your review.",
  },
  {
    value: "APPROVAL_REQUIRED",
    label: "Review every tag",
    description: "Every muse tag waits for you to approve it, with no automatic exceptions.",
  },
  {
    value: "OPEN",
    label: "Open to all muses",
    description:
      "Any approved muse can tag your products and they go live immediately. You're still notified and can remove any tag.",
  },
];

export const BRAND_TAG_POLICY_LABELS: Record<BrandTagReviewPolicyValue, string> = {
  TRUSTED_ONLY: "Trusted muses only",
  APPROVAL_REQUIRED: "Review every tag",
  OPEN: "Open to all muses",
};

export const BRAND_MEMBER_TAG_ACCESS_OPTIONS: {
  value: BrandMemberTagAccessValue;
  label: string;
  description: string;
}[] = [
  {
    value: "APPROVAL_REQUIRED",
    label: "I approve each tag",
    description:
      "A member's tag always waits for you, even if you trust muses automatically. Members never earn commission.",
  },
  {
    value: "SAME_AS_MUSES",
    label: "Same rules as muses",
    description:
      "A member's tag follows the muse rule above, including automatic approval for verified buyers. Members never earn commission.",
  },
  {
    value: "MUSES_ONLY",
    label: "Only muses can tag my products",
    description: "Members can't tag your products at all.",
  },
];

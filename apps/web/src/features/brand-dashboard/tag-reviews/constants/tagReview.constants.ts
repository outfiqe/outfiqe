import type { BrandMemberTagAccessValue } from "../../api/brandDashboardSchemas";
import type { BrandTagReviewPolicyValue } from "../api/tagReviewSchemas";

export const TAG_REVIEW_QUERY_PARAM = {
  STATUS: "status",
  TAGGED_AS: "by",
} as const;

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
    label: "Review every member tag",
    description:
      "Every member tag waits for you to accept or reject, even if you trust muses automatically. Members never earn commission.",
  },
  {
    value: "SAME_AS_MUSES",
    label: "Same as muses",
    description:
      "Member tags follow your tag review rule above, including automatic approval for verified buyers. Members never earn commission.",
  },
];

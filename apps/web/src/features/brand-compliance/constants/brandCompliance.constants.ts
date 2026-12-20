import type {
  BrandBusinessType,
  BrandOutstandingRequirement,
  BrandSellingBlocker,
  BrandVerificationDocumentKind,
  BrandVerificationStatus,
} from "@outfiqe/types";

export const COMPLIANCE_PATH = "/compliance";

export const COMPLIANCE_SECTION_ANCHOR = {
  BUSINESS_DETAILS: "business-details",
  SELLER_AGREEMENT: "seller-agreement",
} as const;

type ComplianceSectionAnchor =
  (typeof COMPLIANCE_SECTION_ANCHOR)[keyof typeof COMPLIANCE_SECTION_ANCHOR];
export const BRAND_COMPLIANCE_QUERY_ROOT = "brand-compliance";

export const BUSINESS_TYPE_LABELS: Record<BrandBusinessType, string> = {
  SOLE_PROPRIETORSHIP: "Sole proprietorship",
  PARTNERSHIP: "Partnership",
  PRIVATE_LIMITED: "Private limited company",
  PUBLIC_LIMITED: "Public limited company",
  COOPERATIVE: "Cooperative",
  OTHER: "Other",
};

export const DOCUMENT_KIND_LABELS: Record<BrandVerificationDocumentKind, string> = {
  BUSINESS_REGISTRATION: "Business registration",
  TAX_REGISTRATION: "Tax registration",
  REPRESENTATIVE_AUTHORITY: "Representative authority",
  OTHER: "Other",
};

export const VERIFICATION_STATUS_LABELS: Record<BrandVerificationStatus, string> = {
  SUBMITTED: "Awaiting review",
  VERIFIED: "Verified",
  REJECTED: "Needs changes",
};

export const REQUIREMENT_LABELS: Record<BrandOutstandingRequirement, string> = {
  VERIFICATION_NOT_SUBMITTED: "Add your business details",
  VERIFICATION_AWAITING_REVIEW: "Your business details are awaiting review",
  VERIFICATION_REJECTED: "Update your business details and send them again",
  SELLER_AGREEMENT_NOT_ACCEPTED: "Accept the seller agreement",
};

export const REQUIREMENT_SECTION_ANCHORS: Record<
  BrandOutstandingRequirement,
  ComplianceSectionAnchor
> = {
  VERIFICATION_NOT_SUBMITTED: COMPLIANCE_SECTION_ANCHOR.BUSINESS_DETAILS,
  VERIFICATION_AWAITING_REVIEW: COMPLIANCE_SECTION_ANCHOR.BUSINESS_DETAILS,
  VERIFICATION_REJECTED: COMPLIANCE_SECTION_ANCHOR.BUSINESS_DETAILS,
  SELLER_AGREEMENT_NOT_ACCEPTED: COMPLIANCE_SECTION_ANCHOR.SELLER_AGREEMENT,
};

export const VERIFICATION_STATUS_BADGE_TONES: Record<
  BrandVerificationStatus,
  "neutral" | "success" | "negative"
> = {
  SUBMITTED: "neutral",
  VERIFIED: "success",
  REJECTED: "negative",
};

export const SELLING_BLOCKER_LABELS: Record<BrandSellingBlocker, string> = {
  ACCOUNT_SUSPENDED: "Your account is suspended.",
  REQUIREMENTS_OUTSTANDING: "Complete the requirements below.",
};

export const DOCUMENT_ACCEPT_ATTRIBUTE = "application/pdf,image/jpeg,image/png,image/webp";
export const DOCUMENT_MAX_SIZE_MB = 5;
export const DOCUMENT_MAX_SIZE_BYTES = DOCUMENT_MAX_SIZE_MB * 1024 * 1024;
export const MAX_ACTIVE_DOCUMENTS = 8;

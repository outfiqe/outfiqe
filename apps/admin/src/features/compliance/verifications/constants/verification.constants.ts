import type {
  BrandBusinessType,
  BrandOutstandingRequirement,
  BrandSellingBlocker,
  BrandVerificationDocumentKind,
} from "@outfiqe/types";

import { COMPLIANCE_QUERY_ROOT } from "../../constants/compliance.constants";
import {
  NOT_SUBMITTED_STATUS,
  VERIFICATION_STATUS_VALUES,
  type VerificationStatusFilter,
} from "../api/verificationsSchemas";

export const VERIFICATIONS_KEY = [COMPLIANCE_QUERY_ROOT, "verifications"] as const;

export const verificationDetailKey = (brandId: string) =>
  [COMPLIANCE_QUERY_ROOT, "verification", brandId] as const;

export const ALL_STATUSES_FILTER = "ALL";

export const STATUS_FILTER_VALUES: (VerificationStatusFilter | typeof ALL_STATUSES_FILTER)[] = [
  ...VERIFICATION_STATUS_VALUES,
  NOT_SUBMITTED_STATUS,
  ALL_STATUSES_FILTER,
];

export const VERIFICATION_STATUS_LABELS: Record<VerificationStatusFilter, string> = {
  SUBMITTED: "Awaiting review",
  VERIFIED: "Verified",
  REJECTED: "Rejected",
  NOT_SUBMITTED: "Not submitted",
};

export const VERIFICATION_STATUS_TONES: Record<
  VerificationStatusFilter,
  "neutral" | "positive" | "negative"
> = {
  SUBMITTED: "neutral",
  VERIFIED: "positive",
  REJECTED: "negative",
  NOT_SUBMITTED: "neutral",
};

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

export const OUTSTANDING_REQUIREMENT_LABELS: Record<BrandOutstandingRequirement, string> = {
  VERIFICATION_NOT_SUBMITTED: "Business details have not been submitted",
  VERIFICATION_AWAITING_REVIEW: "Business details are awaiting review",
  VERIFICATION_REJECTED: "Business details were rejected",
  SELLER_AGREEMENT_NOT_ACCEPTED: "The seller agreement has not been accepted",
};

export const SELLING_BLOCKER_LABELS: Record<BrandSellingBlocker, string> = {
  ACCOUNT_SUSPENDED: "The account is suspended",
  REQUIREMENTS_OUTSTANDING: "Requirements are outstanding",
};

export const REVIEW_REASON_MAX_LENGTH = 500;

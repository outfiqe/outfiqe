import { BrandVerificationStatus } from "#generated/prisma/enums.js";
import { IMAGE_MIME_TYPE } from "#lib/image-type.utils.js";

import type { VerificationDetails } from "./brand-compliance.types.js";

export const VERIFICATION_NAME_MAX_LENGTH = 200;
export const VERIFICATION_REFERENCE_MAX_LENGTH = 100;
export const VERIFICATION_ADDRESS_MAX_LENGTH = 500;
export const VERIFICATION_CONTACT_MAX_LENGTH = 500;
export const VERIFICATION_RETURN_TERMS_MAX_LENGTH = 5_000;
export const REVIEW_REASON_MAX_LENGTH = 500;

export const FIELDS_LOCKED_AFTER_VERIFICATION = [
  "legalName",
  "businessType",
  "registrationNumber",
  "registrationAuthority",
  "panNumber",
  "isVatRegistered",
  "vatNumber",
  "registeredAddress",
  "representativeName",
  "representativeRole",
] as const satisfies readonly (keyof VerificationDetails)[];

export const RESUBMITTABLE_STATUSES: BrandVerificationStatus[] = [
  BrandVerificationStatus.SUBMITTED,
  BrandVerificationStatus.REJECTED,
];

export const NOT_SUBMITTED_FILTER = "NOT_SUBMITTED";

export const PDF_MIME_TYPE = "application/pdf";
export const PDF_FILE_SIGNATURE = Buffer.from("%PDF-", "ascii");

export const EXTENSION_BY_DOCUMENT_MIME_TYPE = {
  [PDF_MIME_TYPE]: ".pdf",
  [IMAGE_MIME_TYPE.JPEG]: ".jpg",
  [IMAGE_MIME_TYPE.PNG]: ".png",
  [IMAGE_MIME_TYPE.WEBP]: ".webp",
} as const;

export const DOCUMENT_FIELD_NAME = "file";
export const DOCUMENT_MAX_SIZE_MB = 5;
export const DOCUMENT_MAX_SIZE_BYTES = DOCUMENT_MAX_SIZE_MB * 1024 * 1024;
export const DOCUMENT_FILES_PER_UPLOAD = 1;
export const DOCUMENT_TEXT_FIELDS_PER_UPLOAD = 1;
export const MAX_ACTIVE_DOCUMENTS = 8;
export const DOCUMENT_FILE_BASE_NAME_MAX_LENGTH = 120;
export const DEFAULT_DOCUMENT_BASE_NAME = "document";

export const ACCEPTANCE_HISTORY_LIMIT = 20;
export const DEFAULT_VERIFICATION_PAGE_SIZE = 20;
export const MAX_VERIFICATION_PAGE_SIZE = 50;

export const VERIFICATION_SAVE_RATE_LIMIT_MAX_REQUESTS = 20;
export const DOCUMENT_CHANGE_RATE_LIMIT_MAX_REQUESTS = 30;
export const COMPLIANCE_RATE_LIMIT_WINDOW_MINUTES = 15;

export const OUTSTANDING_REQUIREMENT = {
  VERIFICATION_NOT_SUBMITTED: "VERIFICATION_NOT_SUBMITTED",
  VERIFICATION_AWAITING_REVIEW: "VERIFICATION_AWAITING_REVIEW",
  VERIFICATION_REJECTED: "VERIFICATION_REJECTED",
  SELLER_AGREEMENT_NOT_ACCEPTED: "SELLER_AGREEMENT_NOT_ACCEPTED",
} as const;

export const SELLING_BLOCKER = {
  ACCOUNT_SUSPENDED: "ACCOUNT_SUSPENDED",
  REQUIREMENTS_OUTSTANDING: "REQUIREMENTS_OUTSTANDING",
} as const;

export const BRAND_AUDIT_TARGET_TYPE = "brand";
export const SELLING_ENFORCEMENT_AUDIT_TARGET_TYPE = "platform-setting";

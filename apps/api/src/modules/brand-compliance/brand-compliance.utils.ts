import { AccountStatus, BrandVerificationStatus } from "#generated/prisma/enums.js";
import { detectImageMimeType } from "#lib/image-type.utils.js";

import {
  DEFAULT_DOCUMENT_BASE_NAME,
  DOCUMENT_FILE_BASE_NAME_MAX_LENGTH,
  EXTENSION_BY_DOCUMENT_MIME_TYPE,
  FIELDS_LOCKED_AFTER_VERIFICATION,
  OUTSTANDING_REQUIREMENT,
  PDF_FILE_SIGNATURE,
  PDF_MIME_TYPE,
  SELLING_BLOCKER,
} from "./brand-compliance.constants.js";
import type { SaveVerificationBody } from "./brand-compliance.schemas.js";
import type {
  OutstandingRequirement,
  SellingBlocker,
  VerificationDetails,
} from "./brand-compliance.types.js";

export type DocumentMimeType = keyof typeof EXTENSION_BY_DOCUMENT_MIME_TYPE;

export const detectDocumentMimeType = (fileBytes: Buffer): DocumentMimeType | null => {
  const startsLikePdf = fileBytes.subarray(0, PDF_FILE_SIGNATURE.length).equals(PDF_FILE_SIGNATURE);
  return startsLikePdf ? PDF_MIME_TYPE : detectImageMimeType(fileBytes);
};

export const toStoredDocumentName = (originalName: string, mimeType: DocumentMimeType): string => {
  const leafName = originalName.split(/[\\/]/).at(-1) ?? "";
  const baseName = leafName
    .replace(/\p{Cc}/gu, "")
    .replace(/\.[^.]*$/, "")
    .trim()
    .slice(0, DOCUMENT_FILE_BASE_NAME_MAX_LENGTH);
  return `${baseName || DEFAULT_DOCUMENT_BASE_NAME}${EXTENSION_BY_DOCUMENT_MIME_TYPE[mimeType]}`;
};

export const toVerificationDetails = ({
  vatNumber,
  ...details
}: SaveVerificationBody): VerificationDetails => ({
  ...details,
  vatNumber: details.isVatRegistered ? (vatNumber ?? null) : null,
});

export const changesLockedDetails = (
  verified: VerificationDetails,
  requested: VerificationDetails,
): boolean =>
  FIELDS_LOCKED_AFTER_VERIFICATION.some((field) => verified[field] !== requested[field]);

const VERIFICATION_REQUIREMENT_BY_STATUS: Record<
  BrandVerificationStatus,
  OutstandingRequirement | null
> = {
  [BrandVerificationStatus.SUBMITTED]: OUTSTANDING_REQUIREMENT.VERIFICATION_AWAITING_REVIEW,
  [BrandVerificationStatus.REJECTED]: OUTSTANDING_REQUIREMENT.VERIFICATION_REJECTED,
  [BrandVerificationStatus.VERIFIED]: null,
};

export const listOutstandingRequirements = (
  verificationStatus: BrandVerificationStatus | null,
  hasPendingSellerAgreement: boolean,
): OutstandingRequirement[] => {
  const verificationRequirement = verificationStatus
    ? VERIFICATION_REQUIREMENT_BY_STATUS[verificationStatus]
    : OUTSTANDING_REQUIREMENT.VERIFICATION_NOT_SUBMITTED;

  return [
    ...(verificationRequirement ? [verificationRequirement] : []),
    ...(hasPendingSellerAgreement ? [OUTSTANDING_REQUIREMENT.SELLER_AGREEMENT_NOT_ACCEPTED] : []),
  ];
};

export const listSellingBlockers = ({
  accountStatus,
  sellingHeldAt,
}: {
  accountStatus: AccountStatus;
  sellingHeldAt: Date | null;
}): SellingBlocker[] => [
  ...(accountStatus === AccountStatus.ACTIVE ? [] : [SELLING_BLOCKER.ACCOUNT_SUSPENDED]),
  ...(sellingHeldAt === null ? [] : [SELLING_BLOCKER.REQUIREMENTS_OUTSTANDING]),
];

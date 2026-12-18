import { HTTP_STATUS } from "#constants/http.constants.js";
import { AppError } from "#middlewares/error-handler.js";

import { DOCUMENT_MAX_SIZE_MB, MAX_ACTIVE_DOCUMENTS } from "./brand-compliance.constants.js";

export const brandComplianceErrors = {
  brandNotLinked: () =>
    new AppError("BRAND_NOT_FOUND", "No brand is linked to this account.", HTTP_STATUS.NOT_FOUND),

  brandNotFound: () => new AppError("NOT_FOUND", "Brand not found.", HTTP_STATUS.NOT_FOUND),

  ownerRequired: () =>
    new AppError(
      "BRAND_OWNER_REQUIRED",
      "Only the brand owner can manage business verification.",
      HTTP_STATUS.FORBIDDEN,
    ),

  brandSuspended: () =>
    new AppError(
      "BRAND_SUSPENDED",
      "This brand's account is suspended and can't be acted on right now.",
      HTTP_STATUS.FORBIDDEN,
    ),

  verifiedDetailsLocked: () =>
    new AppError(
      "VERIFIED_DETAILS_LOCKED",
      "These details are verified. Only the representative's phone and email, the complaint contact and the return terms can be changed.",
      HTTP_STATUS.CONFLICT,
    ),

  verifiedDocumentsLocked: () =>
    new AppError(
      "VERIFIED_DOCUMENTS_LOCKED",
      "Documents can't be changed once the business is verified.",
      HTTP_STATUS.CONFLICT,
    ),

  verificationRequired: () =>
    new AppError(
      "VERIFICATION_REQUIRED",
      "Save your business details before adding documents.",
      HTTP_STATUS.CONFLICT,
    ),

  verificationNotFound: () =>
    new AppError(
      "NOT_FOUND",
      "This brand has not submitted business details.",
      HTTP_STATUS.NOT_FOUND,
    ),

  verificationChanged: () =>
    new AppError(
      "VERIFICATION_CHANGED",
      "This verification changed since it was opened. Reload it and try again.",
      HTTP_STATUS.CONFLICT,
    ),

  documentNotFound: () => new AppError("NOT_FOUND", "Document not found.", HTTP_STATUS.NOT_FOUND),

  documentMissing: () =>
    new AppError("NO_FILES", "Attach a document.", HTTP_STATUS.UNPROCESSABLE_ENTITY),

  documentTypeNotAllowed: () =>
    new AppError(
      "INVALID_FILE",
      "Only PDF, JPEG, PNG or WebP files are allowed.",
      HTTP_STATUS.UNPROCESSABLE_ENTITY,
    ),

  documentUploadRejected: () =>
    new AppError(
      "INVALID_FILE",
      `Attach one file of ${DOCUMENT_MAX_SIZE_MB} MB or smaller.`,
      HTTP_STATUS.UNPROCESSABLE_ENTITY,
    ),

  documentLimitReached: () =>
    new AppError(
      "DOCUMENT_LIMIT_REACHED",
      `You can keep up to ${MAX_ACTIVE_DOCUMENTS} documents. Remove one first.`,
      HTTP_STATUS.CONFLICT,
    ),

  sellerAgreementNotPublished: () =>
    new AppError(
      "SELLER_AGREEMENT_NOT_PUBLISHED",
      "Publish a seller agreement before turning on selling requirements.",
      HTTP_STATUS.CONFLICT,
    ),
};

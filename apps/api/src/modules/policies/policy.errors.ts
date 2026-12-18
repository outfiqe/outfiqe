import { HTTP_STATUS } from "#constants/http.constants.js";
import { AppError } from "#middlewares/error-handler.js";

import { AGREEMENT_REQUIRED_CODE, AGREEMENT_REQUIRED_MESSAGE } from "./policy.constants.js";
import type { PendingDocument } from "./policy.types.js";

export const policyErrors = {
  agreementRequired: (pendingDocuments: PendingDocument[], status: number) =>
    new AppError(AGREEMENT_REQUIRED_CODE, AGREEMENT_REQUIRED_MESSAGE, status, {
      pendingDocuments,
    }),
  versionNotFound: () =>
    new AppError(
      "POLICY_VERSION_NOT_FOUND",
      "This document version doesn't exist.",
      HTTP_STATUS.NOT_FOUND,
    ),
  versionNotAcceptable: () =>
    new AppError(
      "POLICY_VERSION_NOT_ACCEPTABLE",
      "This document version can't be accepted. Refresh and review the latest one.",
      HTTP_STATUS.BAD_REQUEST,
    ),
  brandAgreementPending: () =>
    new AppError(
      "BRAND_AGREEMENT_PENDING",
      "The brand owner needs to accept the latest seller agreement before this can be done.",
      HTTP_STATUS.FORBIDDEN,
    ),
  brandOwnerRequired: () =>
    new AppError(
      "BRAND_OWNER_REQUIRED",
      "Only the brand owner can accept this agreement.",
      HTTP_STATUS.FORBIDDEN,
    ),
  signatoryRequired: () =>
    new AppError(
      "SIGNATORY_REQUIRED",
      "Enter the name and role of the person accepting for the brand.",
      HTTP_STATUS.UNPROCESSABLE_ENTITY,
    ),
  impersonationForbidden: () =>
    new AppError(
      "IMPERSONATION_FORBIDDEN",
      "You can't accept agreements while viewing another account.",
      HTTP_STATUS.FORBIDDEN,
    ),
  draftAlreadyExists: () =>
    new AppError(
      "DRAFT_ALREADY_EXISTS",
      "This document already has a draft. Edit or delete it first.",
      HTTP_STATUS.CONFLICT,
    ),
  versionNotDraft: () =>
    new AppError(
      "POLICY_VERSION_NOT_DRAFT",
      "Only a draft can be changed, deleted or published.",
      HTTP_STATUS.CONFLICT,
    ),
  effectiveAtInPast: () =>
    new AppError(
      "EFFECTIVE_AT_IN_PAST",
      "The effective date can't be in the past.",
      HTTP_STATUS.UNPROCESSABLE_ENTITY,
    ),
};

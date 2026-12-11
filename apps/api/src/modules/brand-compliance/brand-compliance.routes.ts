import { millisecondsInMinute } from "date-fns/constants";
import { Router } from "express";

import { rateLimit } from "#middlewares/rate-limit.js";
import { requireActiveAuth } from "#middlewares/require-active-account.js";
import { getAuthPrincipal, requireAuth } from "#middlewares/require-auth.js";
import { validate } from "#middlewares/validate.js";

import {
  COMPLIANCE_RATE_LIMIT_WINDOW_MINUTES,
  DOCUMENT_CHANGE_RATE_LIMIT_MAX_REQUESTS,
  VERIFICATION_SAVE_RATE_LIMIT_MAX_REQUESTS,
} from "./brand-compliance.constants.js";
import { brandComplianceController } from "./brand-compliance.controller.js";
import {
  ownDocumentParamSchema,
  saveVerificationSchema,
  uploadDocumentSchema,
} from "./brand-compliance.schemas.js";
import { handleDocumentUpload } from "./verification-document.http.js";

const buildOwnerWriteRateLimit = (namespace: string, max: number) =>
  rateLimit({
    namespace,
    windowMs: COMPLIANCE_RATE_LIMIT_WINDOW_MINUTES * millisecondsInMinute,
    max,
    keyGenerator: (_req, res) => getAuthPrincipal(res)?.userId,
    message: "Too many attempts. Please wait a few minutes and try again.",
  });

const verificationSaveRateLimit = buildOwnerWriteRateLimit(
  "brand-verification-save",
  VERIFICATION_SAVE_RATE_LIMIT_MAX_REQUESTS,
);

const documentChangeRateLimit = buildOwnerWriteRateLimit(
  "brand-verification-document",
  DOCUMENT_CHANGE_RATE_LIMIT_MAX_REQUESTS,
);

export const brandComplianceRoutes = Router();

brandComplianceRoutes.get("/me", requireAuth, brandComplianceController.getOverview);

brandComplianceRoutes.put(
  "/me/verification",
  ...requireActiveAuth,
  verificationSaveRateLimit,
  validate({ body: saveVerificationSchema }),
  brandComplianceController.saveVerification,
);

brandComplianceRoutes.get("/me/documents", requireAuth, brandComplianceController.listDocuments);

brandComplianceRoutes.post(
  "/me/documents",
  ...requireActiveAuth,
  documentChangeRateLimit,
  handleDocumentUpload,
  validate({ body: uploadDocumentSchema }),
  brandComplianceController.uploadDocument,
);

brandComplianceRoutes.get(
  "/me/documents/:documentId",
  requireAuth,
  validate({ params: ownDocumentParamSchema }),
  brandComplianceController.downloadDocument,
);

brandComplianceRoutes.delete(
  "/me/documents/:documentId",
  ...requireActiveAuth,
  documentChangeRateLimit,
  validate({ params: ownDocumentParamSchema }),
  brandComplianceController.removeDocument,
);

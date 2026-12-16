import type { Request, Response } from "express";

import { HTTP_STATUS } from "#constants/http.constants.js";
import { sendSuccess } from "#lib/api-response.utils.js";
import { requireAuthPrincipal } from "#middlewares/require-auth.js";
import { validated } from "#middlewares/validate.js";

import { brandComplianceErrors } from "./brand-compliance.errors.js";
import type {
  OwnDocumentParam,
  SaveVerificationBody,
  UploadDocumentBody,
} from "./brand-compliance.schemas.js";
import { brandComplianceService } from "./brand-compliance.service.js";
import { sendDocumentDownload } from "./verification-document.http.js";
import { verificationDocumentService } from "./verification-document.service.js";

export const brandComplianceController = {
  async getOverview(_req: Request, res: Response) {
    const { userId } = requireAuthPrincipal(res);
    const overview = await brandComplianceService.getOverview(userId);
    sendSuccess(res, overview, "Brand compliance.");
  },

  async saveVerification(_req: Request, res: Response) {
    const { userId } = requireAuthPrincipal(res);
    const body = validated.body<SaveVerificationBody>(res);
    const overview = await brandComplianceService.saveVerification(userId, body);
    sendSuccess(res, overview, "Business details saved.");
  },

  async listDocuments(_req: Request, res: Response) {
    const { userId } = requireAuthPrincipal(res);
    const documents = await verificationDocumentService.listOwn(userId);
    sendSuccess(res, documents, "Verification documents.");
  },

  async uploadDocument(req: Request, res: Response) {
    const { userId } = requireAuthPrincipal(res);
    const { kind } = validated.body<UploadDocumentBody>(res);
    if (!req.file) throw brandComplianceErrors.documentMissing();

    const document = await verificationDocumentService.upload(userId, {
      kind,
      originalName: req.file.originalname,
      fileBytes: req.file.buffer,
    });
    sendSuccess(res, document, "Document added.", HTTP_STATUS.CREATED);
  },

  async removeDocument(_req: Request, res: Response) {
    const { userId } = requireAuthPrincipal(res);
    const { documentId } = validated.params<OwnDocumentParam>(res);
    await verificationDocumentService.remove(userId, documentId);
    sendSuccess(res, null, "Document removed.");
  },

  async downloadDocument(_req: Request, res: Response) {
    const { userId } = requireAuthPrincipal(res);
    const { documentId } = validated.params<OwnDocumentParam>(res);
    sendDocumentDownload(res, await verificationDocumentService.downloadOwn(userId, documentId));
  },
};

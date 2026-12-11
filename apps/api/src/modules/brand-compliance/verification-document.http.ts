import type { NextFunction, Request, Response } from "express";
import multer from "multer";

import {
  DOCUMENT_FIELD_NAME,
  DOCUMENT_FILES_PER_UPLOAD,
  DOCUMENT_MAX_SIZE_BYTES,
  DOCUMENT_TEXT_FIELDS_PER_UPLOAD,
} from "./brand-compliance.constants.js";
import { brandComplianceErrors } from "./brand-compliance.errors.js";
import type { VerificationDocumentContent } from "./brand-compliance.types.js";

const documentUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: DOCUMENT_MAX_SIZE_BYTES,
    files: DOCUMENT_FILES_PER_UPLOAD,
    fields: DOCUMENT_TEXT_FIELDS_PER_UPLOAD,
  },
});

export const handleDocumentUpload = (req: Request, res: Response, next: NextFunction) => {
  documentUpload.single(DOCUMENT_FIELD_NAME)(req, res, (error: unknown) => {
    if (error instanceof multer.MulterError) {
      next(brandComplianceErrors.documentUploadRejected());
      return;
    }
    next(error);
  });
};

export const sendDocumentDownload = (
  res: Response,
  { fileName, mimeType, content }: VerificationDocumentContent,
): void => {
  res.attachment(fileName);
  res.set({ "Content-Type": mimeType, "Cache-Control": "private, no-store" });
  res.send(Buffer.from(content));
};

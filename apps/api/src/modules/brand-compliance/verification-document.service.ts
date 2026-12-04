import type { BrandVerificationDocumentKind } from "#generated/prisma/enums.js";

import { brandComplianceErrors } from "./brand-compliance.errors.js";
import { requireActiveOwnedBrandId, requireOwnedBrandId } from "./brand-compliance.guards.js";
import { brandComplianceRepository } from "./brand-compliance.repository.js";
import type {
  VerificationDocumentContent,
  VerificationDocumentRecord,
} from "./brand-compliance.types.js";
import { detectDocumentMimeType, toStoredDocumentName } from "./brand-compliance.utils.js";
import {
  DOCUMENT_CHANGE_OUTCOME,
  verificationDocumentRepository,
} from "./verification-document.repository.js";

type UploadedDocument = {
  kind: BrandVerificationDocumentKind;
  originalName: string;
  fileBytes: Buffer;
};

const requireVerification = async (brandId: string): Promise<void> => {
  const verification = await brandComplianceRepository.findVerification(brandId);
  if (!verification) throw brandComplianceErrors.verificationRequired();
};

const download = async (
  brandId: string,
  documentId: string,
): Promise<VerificationDocumentContent> => {
  const document = await verificationDocumentRepository.findContent(brandId, documentId);
  if (!document) throw brandComplianceErrors.documentNotFound();
  return document;
};

export const verificationDocumentService = {
  download,

  async listOwn(userId: string): Promise<{ documents: VerificationDocumentRecord[] }> {
    const brandId = await requireOwnedBrandId(userId);
    return { documents: await verificationDocumentRepository.listActive(brandId) };
  },

  async upload(
    userId: string,
    { kind, originalName, fileBytes }: UploadedDocument,
  ): Promise<VerificationDocumentRecord> {
    const brandId = await requireActiveOwnedBrandId(userId);
    const mimeType = detectDocumentMimeType(fileBytes);
    if (!mimeType) throw brandComplianceErrors.documentTypeNotAllowed();
    await requireVerification(brandId);

    const addition = await verificationDocumentRepository.add(brandId, {
      kind,
      mimeType,
      fileName: toStoredDocumentName(originalName, mimeType),
      sizeBytes: fileBytes.length,
      content: new Uint8Array(fileBytes),
      uploadedById: userId,
    });
    if (addition.outcome === DOCUMENT_CHANGE_OUTCOME.APPLIED) return addition.document;
    if (addition.outcome === DOCUMENT_CHANGE_OUTCOME.LIMIT_REACHED) {
      throw brandComplianceErrors.documentLimitReached();
    }
    throw brandComplianceErrors.verifiedDocumentsLocked();
  },

  async remove(userId: string, documentId: string): Promise<void> {
    const brandId = await requireActiveOwnedBrandId(userId);
    await requireVerification(brandId);

    const outcome = await verificationDocumentRepository.remove(brandId, documentId);
    if (outcome === DOCUMENT_CHANGE_OUTCOME.NOT_FOUND) {
      throw brandComplianceErrors.documentNotFound();
    }
    if (outcome === DOCUMENT_CHANGE_OUTCOME.VERIFIED_LOCKED) {
      throw brandComplianceErrors.verifiedDocumentsLocked();
    }
  },

  async downloadOwn(userId: string, documentId: string): Promise<VerificationDocumentContent> {
    return download(await requireOwnedBrandId(userId), documentId);
  },
};

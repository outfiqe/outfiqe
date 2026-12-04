import { prisma } from "#db/prisma.js";
import type { Prisma } from "#generated/prisma/client.js";
import { BrandVerificationStatus } from "#generated/prisma/enums.js";

import { MAX_ACTIVE_DOCUMENTS } from "./brand-compliance.constants.js";
import type {
  NewVerificationDocument,
  VerificationDocumentContent,
  VerificationDocumentRecord,
} from "./brand-compliance.types.js";

export const DOCUMENT_CHANGE_OUTCOME = {
  APPLIED: "APPLIED",
  VERIFIED_LOCKED: "VERIFIED_LOCKED",
  LIMIT_REACHED: "LIMIT_REACHED",
  NOT_FOUND: "NOT_FOUND",
} as const;

type DocumentRemovalOutcome =
  | typeof DOCUMENT_CHANGE_OUTCOME.APPLIED
  | typeof DOCUMENT_CHANGE_OUTCOME.VERIFIED_LOCKED
  | typeof DOCUMENT_CHANGE_OUTCOME.NOT_FOUND;

type DocumentAddition =
  | { outcome: typeof DOCUMENT_CHANGE_OUTCOME.APPLIED; document: VerificationDocumentRecord }
  | { outcome: typeof DOCUMENT_CHANGE_OUTCOME.VERIFIED_LOCKED }
  | { outcome: typeof DOCUMENT_CHANGE_OUTCOME.LIMIT_REACHED };

const documentSelect = {
  id: true,
  kind: true,
  fileName: true,
  mimeType: true,
  sizeBytes: true,
  createdAt: true,
} as const;

const activeDocumentsOf = (brandId: string): Prisma.BrandVerificationDocumentWhereInput => ({
  removedAt: null,
  brandVerification: { brandId },
});

const lockEditableVerification = async (
  tx: Prisma.TransactionClient,
  brandId: string,
): Promise<string | null> => {
  const { count } = await tx.brandVerification.updateMany({
    where: { brandId, status: { not: BrandVerificationStatus.VERIFIED } },
    data: { updatedAt: new Date() },
  });
  if (count === 0) return null;
  const { id } = await tx.brandVerification.findUniqueOrThrow({
    where: { brandId },
    select: { id: true },
  });
  return id;
};

const markSubmissionChanged = async (
  tx: Prisma.TransactionClient,
  brandId: string,
): Promise<void> => {
  await tx.brandVerification.updateMany({
    where: { brandId, status: BrandVerificationStatus.SUBMITTED },
    data: { submittedAt: new Date() },
  });
};

export const verificationDocumentRepository = {
  listActive(brandId: string): Promise<VerificationDocumentRecord[]> {
    return prisma.brandVerificationDocument.findMany({
      where: activeDocumentsOf(brandId),
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      take: MAX_ACTIVE_DOCUMENTS,
      select: documentSelect,
    });
  },

  findContent(brandId: string, documentId: string): Promise<VerificationDocumentContent | null> {
    return prisma.brandVerificationDocument.findFirst({
      where: { ...activeDocumentsOf(brandId), id: documentId },
      select: { fileName: true, mimeType: true, content: true },
    });
  },

  add(brandId: string, document: NewVerificationDocument): Promise<DocumentAddition> {
    return prisma.$transaction(async (tx): Promise<DocumentAddition> => {
      const brandVerificationId = await lockEditableVerification(tx, brandId);
      if (!brandVerificationId) return { outcome: DOCUMENT_CHANGE_OUTCOME.VERIFIED_LOCKED };

      const activeCount = await tx.brandVerificationDocument.count({
        where: activeDocumentsOf(brandId),
      });
      if (activeCount >= MAX_ACTIVE_DOCUMENTS) {
        return { outcome: DOCUMENT_CHANGE_OUTCOME.LIMIT_REACHED };
      }

      const created = await tx.brandVerificationDocument.create({
        data: { ...document, brandVerificationId },
        select: documentSelect,
      });
      await markSubmissionChanged(tx, brandId);
      return { outcome: DOCUMENT_CHANGE_OUTCOME.APPLIED, document: created };
    });
  },

  remove(brandId: string, documentId: string): Promise<DocumentRemovalOutcome> {
    return prisma.$transaction(async (tx): Promise<DocumentRemovalOutcome> => {
      const brandVerificationId = await lockEditableVerification(tx, brandId);
      if (!brandVerificationId) return DOCUMENT_CHANGE_OUTCOME.VERIFIED_LOCKED;

      const { count } = await tx.brandVerificationDocument.updateMany({
        where: { id: documentId, brandVerificationId, removedAt: null },
        data: { removedAt: new Date() },
      });
      if (count === 0) return DOCUMENT_CHANGE_OUTCOME.NOT_FOUND;

      await markSubmissionChanged(tx, brandId);
      return DOCUMENT_CHANGE_OUTCOME.APPLIED;
    });
  },
};

import type { PendingPolicyDocument } from "@outfiqe/types";

export const mergePendingDocuments = (
  statusDocuments: PendingPolicyDocument[],
  gatedDocuments: PendingPolicyDocument[],
): PendingPolicyDocument[] => {
  const documentsByType = new Map(
    [...statusDocuments, ...gatedDocuments].map((document) => [document.documentType, document]),
  );
  return [...documentsByType.values()];
};

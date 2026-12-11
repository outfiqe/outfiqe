import { brandComplianceApi } from "../api/brandComplianceApi";

export const openVerificationDocument = async (
  documentId: string,
  fileName: string,
): Promise<void> => {
  const blob = await brandComplianceApi.downloadDocument(documentId);
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  link.click();
  URL.revokeObjectURL(url);
};

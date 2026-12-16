import type {
  BrandComplianceOverview,
  BrandVerificationDetails,
  BrandVerificationDocumentKind,
} from "@outfiqe/types";

import { apiClient } from "@/shared/lib/apiClient";

const OWN_COMPLIANCE_PATH = "/brand-compliance/me";
const DOCUMENTS_PATH = `${OWN_COMPLIANCE_PATH}/documents`;

export const brandComplianceApi = {
  async getOverview(): Promise<BrandComplianceOverview> {
    const res = await apiClient.get<BrandComplianceOverview>(OWN_COMPLIANCE_PATH);
    return res.data;
  },

  async saveVerification(details: BrandVerificationDetails): Promise<BrandComplianceOverview> {
    const res = await apiClient.put<BrandComplianceOverview>(
      `${OWN_COMPLIANCE_PATH}/verification`,
      details,
    );
    return res.data;
  },

  async uploadDocument(kind: BrandVerificationDocumentKind, file: File): Promise<void> {
    const form = new FormData();
    form.append("kind", kind);
    form.append("file", file);
    await apiClient.post(DOCUMENTS_PATH, form);
  },

  async removeDocument(documentId: string): Promise<void> {
    await apiClient.del(`${DOCUMENTS_PATH}/${documentId}`);
  },

  async downloadDocument(documentId: string): Promise<Blob> {
    return apiClient.getBlob(`${DOCUMENTS_PATH}/${documentId}`);
  },
};

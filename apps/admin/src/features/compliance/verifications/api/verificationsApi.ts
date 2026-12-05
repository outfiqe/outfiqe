import { apiClient } from "@/lib/apiClient";

import { COMPLIANCE_PAGE_SIZE } from "../../constants/compliance.constants";
import {
  type VerificationDetail,
  verificationDetailSchema,
  type VerificationPage,
  verificationPageSchema,
  type VerificationStatusFilter,
} from "./verificationsSchemas";

const BASE_PATH = "/platform/brand-compliance";

const brandPath = (brandId: string) => `${BASE_PATH}/brands/${brandId}`;

export const verificationsApi = {
  async list(status?: VerificationStatusFilter, cursor?: string): Promise<VerificationPage> {
    const params = new URLSearchParams({ limit: String(COMPLIANCE_PAGE_SIZE) });
    if (status) params.set("status", status);
    if (cursor) params.set("cursor", cursor);
    const res = await apiClient.get<VerificationPage>(`${BASE_PATH}/verifications?${params}`);
    return verificationPageSchema.parse(res.data);
  },

  async getDetail(brandId: string): Promise<VerificationDetail> {
    const res = await apiClient.get<VerificationDetail>(brandPath(brandId));
    return verificationDetailSchema.parse(res.data);
  },

  downloadDocument(brandId: string, documentId: string): Promise<Blob> {
    return apiClient.getBlob(`${brandPath(brandId)}/documents/${documentId}`);
  },

  async approve(brandId: string, submittedAt: string, note: string): Promise<void> {
    await apiClient.post(`${brandPath(brandId)}/approve`, { submittedAt, note });
  },

  async reject(brandId: string, submittedAt: string, reason: string): Promise<void> {
    await apiClient.post(`${brandPath(brandId)}/reject`, { submittedAt, reason });
  },

  async reopen(brandId: string, reason?: string): Promise<void> {
    await apiClient.post(`${brandPath(brandId)}/reopen`, reason ? { reason } : {});
  },
};

import type { PolicyDocumentType } from "@outfiqe/types";

import { apiClient } from "@/lib/apiClient";

import { COMPLIANCE_PAGE_SIZE } from "../../constants/compliance.constants";
import {
  type PolicyDraftFormValues,
  type PolicyVersion,
  type PolicyVersionPage,
  policyVersionPageSchema,
  policyVersionSchema,
} from "./agreementsSchemas";

const BASE_PATH = "/platform/policies";

const versionPath = (versionId: string) => `${BASE_PATH}/versions/${versionId}`;

const toDraftBody = ({ changeSummary, ...draft }: PolicyDraftFormValues) => ({
  ...draft,
  changeSummary: changeSummary || null,
});

export const agreementsApi = {
  async listVersions(
    documentType: PolicyDocumentType,
    cursor?: string,
  ): Promise<PolicyVersionPage> {
    const params = new URLSearchParams({ limit: String(COMPLIANCE_PAGE_SIZE) });
    if (cursor) params.set("cursor", cursor);
    const res = await apiClient.get<unknown>(`${BASE_PATH}/${documentType}/versions?${params}`);
    return policyVersionPageSchema.parse(res.data);
  },

  async getVersion(versionId: string): Promise<PolicyVersion> {
    const res = await apiClient.get<PolicyVersion>(versionPath(versionId));
    return policyVersionSchema.parse(res.data);
  },

  async createDraft(
    documentType: PolicyDocumentType,
    draft: PolicyDraftFormValues,
  ): Promise<PolicyVersion> {
    const res = await apiClient.post<PolicyVersion>(
      `${BASE_PATH}/${documentType}/versions`,
      toDraftBody(draft),
    );
    return policyVersionSchema.parse(res.data);
  },

  async updateDraft(versionId: string, draft: PolicyDraftFormValues): Promise<PolicyVersion> {
    const res = await apiClient.patch<PolicyVersion>(versionPath(versionId), toDraftBody(draft));
    return policyVersionSchema.parse(res.data);
  },

  async deleteDraft(versionId: string): Promise<void> {
    await apiClient.del(versionPath(versionId));
  },

  async publish(versionId: string, effectiveAt?: string): Promise<void> {
    await apiClient.post(`${versionPath(versionId)}/publish`, effectiveAt ? { effectiveAt } : {});
  },
};

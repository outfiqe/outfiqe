import type { PolicyAcceptanceSource, PolicyDocumentType } from "@outfiqe/types";
import { z } from "zod";

import { apiClient } from "@/lib/apiClient";

import { COMPLIANCE_PAGE_SIZE } from "../../constants/compliance.constants";
import { POLICY_DOCUMENT_TYPE_VALUES } from "../../constants/policyDocuments";

const sourceValues = [
  "REGISTRATION",
  "SOCIAL_SIGN_IN",
  "INVITE",
  "PROMPT",
  "SETTINGS",
  "BRAND_APPLICATION",
] as const satisfies readonly PolicyAcceptanceSource[];

const acceptanceRecordSchema = z.object({
  id: z.string(),
  documentType: z.enum(POLICY_DOCUMENT_TYPE_VALUES),
  versionNumber: z.number(),
  title: z.string(),
  signatoryName: z.string().nullable(),
  signatoryRole: z.string().nullable(),
  source: z.enum(sourceValues),
  acceptedAt: z.string(),
  userName: z.string(),
  userEmail: z.string(),
  brandName: z.string().nullable(),
  ipAddress: z.string().nullable(),
});
export type AcceptanceRecord = z.infer<typeof acceptanceRecordSchema>;

const acceptancePageSchema = z.object({
  acceptances: z.array(acceptanceRecordSchema),
  nextCursor: z.string().nullable(),
});
export type AcceptancePage = z.infer<typeof acceptancePageSchema>;

const acceptanceCountsSchema = z.object({
  counts: z.array(
    z.object({
      documentType: z.enum(POLICY_DOCUMENT_TYPE_VALUES),
      versionId: z.string(),
      versionNumber: z.number(),
      acceptedCount: z.number(),
      pendingCount: z.number(),
    }),
  ),
});
export type AcceptanceCount = z.infer<typeof acceptanceCountsSchema>["counts"][number];

export type AcceptanceFilters = {
  documentType?: PolicyDocumentType;
  versionId?: string;
  userEmail?: string;
  brandId?: string;
};

const BASE_PATH = "/platform/policies";

export const acceptancesApi = {
  async list(filters: AcceptanceFilters, cursor?: string): Promise<AcceptancePage> {
    const params = new URLSearchParams({ limit: String(COMPLIANCE_PAGE_SIZE) });
    Object.entries({ ...filters, cursor }).forEach(([name, value]) => {
      if (value) params.set(name, value);
    });
    const res = await apiClient.get<AcceptancePage>(`${BASE_PATH}/acceptances?${params}`);
    return acceptancePageSchema.parse(res.data);
  },

  async counts(): Promise<AcceptanceCount[]> {
    const res = await apiClient.get<unknown>(`${BASE_PATH}/acceptance-counts`);
    return acceptanceCountsSchema.parse(res.data).counts;
  },
};

import type {
  AccountClosureSource,
  AccountClosureStatus,
  AdminAccountClosureRequestPage,
} from "@outfiqe/types";
import { z } from "zod";

import { apiClient } from "@/lib/apiClient";

import { COMPLIANCE_PAGE_SIZE } from "../../constants/compliance.constants";

export const CLOSURE_STATUS_VALUES = [
  "PENDING",
  "COMPLETED",
  "CANCELLED",
  "REOPENED",
] as const satisfies readonly AccountClosureStatus[];

const closureSourceValues = [
  "SELF_SERVICE",
  "FACEBOOK_DATA_DELETION",
] as const satisfies readonly AccountClosureSource[];

const closureRequestSchema = z.object({
  id: z.string(),
  status: z.enum(CLOSURE_STATUS_VALUES),
  source: z.enum(closureSourceValues),
  reason: z.string().nullable(),
  confirmationCode: z.string(),
  requestedAt: z.string(),
  resolvedAt: z.string().nullable(),
  reopenedAt: z.string().nullable(),
  resolutionNote: z.string().nullable(),
  resolvedByName: z.string().nullable(),
  payoutDetails: z.object({
    isAwaitingNewDetails: z.boolean(),
    hasActiveLink: z.boolean(),
    activeLinkExpiresAt: z.string().nullable(),
  }),
  user: z.object({
    id: z.string(),
    name: z.string(),
    email: z.string(),
    role: z.string(),
    accountStatus: z.string(),
  }),
});

const closurePageSchema = z.object({
  requests: z.array(closureRequestSchema),
  nextCursor: z.string().nullable(),
});

const BASE_PATH = "/platform/account-closure-requests";

export const accountClosuresApi = {
  async list(
    status: AccountClosureStatus,
    cursor?: string,
  ): Promise<AdminAccountClosureRequestPage> {
    const params = new URLSearchParams({ status, limit: String(COMPLIANCE_PAGE_SIZE) });
    if (cursor) params.set("cursor", cursor);
    const res = await apiClient.get<AdminAccountClosureRequestPage>(`${BASE_PATH}?${params}`);
    return closurePageSchema.parse(res.data);
  },

  async complete(requestId: string, note: string): Promise<void> {
    await apiClient.post(`${BASE_PATH}/${requestId}/complete`, { note });
  },

  async cancel(requestId: string, note?: string): Promise<void> {
    await apiClient.post(`${BASE_PATH}/${requestId}/cancel`, note ? { note } : {});
  },

  async issuePayoutDetailLink(requestId: string): Promise<void> {
    await apiClient.post(`${BASE_PATH}/${requestId}/payout-detail-link`);
  },

  async revokePayoutDetailLink(requestId: string, reason: string): Promise<void> {
    await apiClient.post(`${BASE_PATH}/${requestId}/payout-detail-link/revoke`, { reason });
  },
};

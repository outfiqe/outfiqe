import { type NepalBank, nepalBankListSchema } from "@/features/nepal-banks";
import { apiClient } from "@/shared/lib/apiClient";

import type { ClosurePayoutDetailsInput } from "./closurePayoutDetailsSchemas";

export type ClosurePayoutLinkCheck = { valid: boolean };

const PAYOUT_DETAILS_PATH = "/account-closure/payout-details";

export const closurePayoutDetailsApi = {
  async verifyLink(token: string): Promise<ClosurePayoutLinkCheck> {
    const res = await apiClient.post<ClosurePayoutLinkCheck>(`${PAYOUT_DETAILS_PATH}/verify`, {
      token,
    });
    return res.data;
  },

  async listBanks(): Promise<NepalBank[]> {
    const res = await apiClient.get<NepalBank[]>(`${PAYOUT_DETAILS_PATH}/banks`);
    return nepalBankListSchema.parse(res.data);
  },

  async submitDetails(token: string, details: ClosurePayoutDetailsInput): Promise<void> {
    await apiClient.post(PAYOUT_DETAILS_PATH, { token, ...details });
  },
};

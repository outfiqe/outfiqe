import type { AccountClosureOptionsView, AccountClosureRequestView } from "@outfiqe/types";

import { apiClient } from "@/shared/lib/apiClient";

const CLOSURE_REQUEST_PATH = "/account/closure-request";

export type ClosureSubmission = {
  reason?: string;
  password?: string;
  payoutBankAccountId?: string;
};

export const accountPrivacyApi = {
  async exportData(): Promise<unknown> {
    const res = await apiClient.get<unknown>("/account/data-export");
    return res.data;
  },

  async getClosureOptions(): Promise<AccountClosureOptionsView> {
    const res = await apiClient.get<AccountClosureOptionsView>("/account/closure-options");
    return res.data;
  },

  async reopenAccount(token: string): Promise<void> {
    await apiClient.post("/account/reopen", { token });
  },

  async getClosureRequest(): Promise<AccountClosureRequestView | null> {
    const res = await apiClient.get<AccountClosureRequestView | null>(CLOSURE_REQUEST_PATH);
    return res.data;
  },

  async requestClosure(submission: ClosureSubmission): Promise<AccountClosureRequestView> {
    const res = await apiClient.post<AccountClosureRequestView>(CLOSURE_REQUEST_PATH, submission);
    return res.data;
  },

  async cancelClosureRequest(): Promise<void> {
    await apiClient.del(CLOSURE_REQUEST_PATH);
  },
};

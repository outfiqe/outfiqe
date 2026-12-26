import type {
  AgreementStatus,
  OwnPolicyAcceptancePage,
  PolicyAcceptanceSource,
  PolicyAudience,
  PublicPolicyVersionSummary,
} from "@outfiqe/types";

import { apiClient } from "@/shared/lib/apiClient";

export type AcceptPoliciesInput = {
  versionIds: string[];
  signatoryName?: string;
  signatoryRole?: string;
  source?: Extract<PolicyAcceptanceSource, "PROMPT" | "SETTINGS">;
};

export const policiesApi = {
  async listCurrent(): Promise<PublicPolicyVersionSummary[]> {
    const res = await apiClient.get<{ versions: PublicPolicyVersionSummary[] }>(
      "/policies/current",
    );
    return res.data.versions;
  },

  async getAgreementStatus(audience?: PolicyAudience): Promise<AgreementStatus> {
    const res = await apiClient.get<AgreementStatus>("/policies/me/status", {
      params: { audience },
    });
    return res.data;
  },

  async listOwnAcceptances(cursor?: string): Promise<OwnPolicyAcceptancePage> {
    const res = await apiClient.get<OwnPolicyAcceptancePage>("/policies/me/acceptances", {
      params: { cursor },
    });
    return res.data;
  },

  async accept(input: AcceptPoliciesInput): Promise<AgreementStatus> {
    const res = await apiClient.post<AgreementStatus>("/policies/me/acceptances", input);
    return res.data;
  },
};

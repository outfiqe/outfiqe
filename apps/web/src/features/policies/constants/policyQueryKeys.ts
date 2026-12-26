export const POLICY_QUERY_ROOT = "policies";

export const policyQueryKeys = {
  all: [POLICY_QUERY_ROOT] as const,
  current: [POLICY_QUERY_ROOT, "current"] as const,
  agreementStatus: (userId: string | undefined) =>
    [POLICY_QUERY_ROOT, "agreement-status", userId] as const,
  communityAgreementStatus: (userId: string | undefined) =>
    [POLICY_QUERY_ROOT, "community-agreement-status", userId] as const,
  ownAcceptances: (userId: string | undefined) =>
    [POLICY_QUERY_ROOT, "own-acceptances", userId] as const,
};

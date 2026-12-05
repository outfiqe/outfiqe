import type { BrandComplianceOverview } from "@outfiqe/types";

export const needsComplianceAttention = ({
  selling,
  agreement,
  verification,
  outstandingRequirements,
}: BrandComplianceOverview): boolean => {
  if (outstandingRequirements.length === 0) return false;
  return (
    selling.isEnforced || agreement.pendingDocument !== null || verification?.status === "REJECTED"
  );
};

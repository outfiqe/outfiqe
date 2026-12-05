import type { BrandComplianceOverview } from "@outfiqe/types";

import { formatNepalDate } from "@/shared/lib/nepalFormatting";

import { REQUIREMENT_LABELS, SELLING_BLOCKER_LABELS } from "../constants/brandCompliance.constants";
import { ComplianceSection } from "./ComplianceSection";

export const SellingStatusSection = ({ overview }: { overview: BrandComplianceOverview }) => {
  const { account, selling, outstandingRequirements } = overview;
  const { suspensionReason, suspensionExpiresAt } = account;

  return (
    <ComplianceSection title="Selling status">
      <p className="text-sm font-medium text-foreground">
        {selling.canSell ? "Your products can be sold." : "Your products can't be sold right now."}
      </p>
      {selling.blockers.length > 0 && (
        <ul className="mt-1 list-disc pl-5 text-sm text-muted-foreground">
          {selling.blockers.map((blocker) => (
            <li key={blocker}>{SELLING_BLOCKER_LABELS[blocker]}</li>
          ))}
        </ul>
      )}
      {account.status !== "ACTIVE" && suspensionReason && (
        <p className="mt-2 text-sm text-muted-foreground">
          Reason given: {suspensionReason}
          {suspensionExpiresAt && ` (until ${formatNepalDate(suspensionExpiresAt)})`}
        </p>
      )}

      <h3 className="mt-4 text-sm font-medium text-foreground">Outstanding requirements</h3>
      {outstandingRequirements.length === 0 ? (
        <p className="mt-1 text-sm text-muted-foreground">Nothing outstanding.</p>
      ) : (
        <ul className="mt-1 list-disc pl-5 text-sm text-muted-foreground">
          {outstandingRequirements.map((requirement) => (
            <li key={requirement}>{REQUIREMENT_LABELS[requirement]}</li>
          ))}
        </ul>
      )}
    </ComplianceSection>
  );
};

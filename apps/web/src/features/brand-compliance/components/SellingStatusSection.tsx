import { Badge } from "@outfiqe/design-system";
import type { BrandComplianceOverview } from "@outfiqe/types";
import { ArrowRight, CircleCheck, CircleDashed } from "lucide-react";

import { formatNepalDate } from "@/shared/lib/nepalFormatting";

import {
  REQUIREMENT_LABELS,
  REQUIREMENT_SECTION_ANCHORS,
  SELLING_BLOCKER_LABELS,
} from "../constants/brandCompliance.constants";
import { ComplianceSection } from "./ComplianceSection";

const describeOutstandingSteps = (selling: BrandComplianceOverview["selling"]): string => {
  if (!selling.canSell) return "Finish these steps to start selling again.";
  if (selling.isEnforced) return "Finish these steps to keep selling.";
  return "These aren't required yet. Finish them now so selling isn't paused once they are.";
};

export const SellingStatusSection = ({ overview }: { overview: BrandComplianceOverview }) => {
  const { account, selling, outstandingRequirements } = overview;
  const { suspensionReason, suspensionExpiresAt } = account;
  const hasOutstandingSteps = outstandingRequirements.length > 0;

  return (
    <ComplianceSection
      title="Selling status"
      description="Outfiqe sets this from your account and the steps below. There's nothing to switch on here."
      status={
        <Badge tone={selling.canSell ? "success" : "negative"}>
          {selling.canSell ? "Selling" : "Selling paused"}
        </Badge>
      }
    >
      <p className="text-sm font-medium text-foreground">
        {selling.canSell
          ? "Your products are live and shoppers can buy them."
          : "Your products can't be sold right now."}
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

      <div className="mt-5 border-t border-border pt-4">
        <h3 className="text-sm font-medium text-foreground">Steps to finish</h3>
        {hasOutstandingSteps ? (
          <>
            <p className="mt-1 text-sm text-muted-foreground">
              {describeOutstandingSteps(selling)}
            </p>
            <ul className="mt-3 space-y-2">
              {outstandingRequirements.map((requirement) => (
                <li key={requirement}>
                  <a
                    href={`#${REQUIREMENT_SECTION_ANCHORS[requirement]}`}
                    className="group flex items-center gap-3 rounded-xl border border-border px-3.5 py-3 text-sm text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <CircleDashed aria-hidden className="size-4 shrink-0 text-muted-foreground" />
                    <span className="flex-1">{REQUIREMENT_LABELS[requirement]}</span>
                    <ArrowRight
                      aria-hidden
                      className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5"
                    />
                  </a>
                </li>
              ))}
            </ul>
          </>
        ) : (
          <p className="mt-2 flex items-center gap-2 text-sm text-muted-foreground">
            <CircleCheck aria-hidden className="size-4 shrink-0 text-success" />
            All steps are done.
          </p>
        )}
      </div>
    </ComplianceSection>
  );
};

"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { COMPLIANCE_PATH, REQUIREMENT_LABELS } from "../constants/brandCompliance.constants";
import { useBrandComplianceOverview } from "../hooks/useBrandCompliance";
import { needsComplianceAttention } from "../utils/needsComplianceAttention";

export const ComplianceBanner = () => {
  const pathname = usePathname();
  const { data: overview } = useBrandComplianceOverview();

  if (pathname === COMPLIANCE_PATH || !overview || !needsComplianceAttention(overview)) return null;

  return (
    <div role="status" className="mb-5 rounded-xl border border-border bg-muted p-4 text-sm">
      <p className="font-medium text-foreground">
        {overview.selling.canSell
          ? "Your brand has requirements to complete."
          : "Your products can't be sold right now."}
      </p>
      <p className="mt-1 text-muted-foreground">
        {overview.outstandingRequirements
          .map((requirement) => REQUIREMENT_LABELS[requirement])
          .join(" · ")}
      </p>
      <Link
        href={COMPLIANCE_PATH}
        className="mt-2 inline-block font-medium text-foreground underline underline-offset-2"
      >
        Open Compliance
      </Link>
    </div>
  );
};

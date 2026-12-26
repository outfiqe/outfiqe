import type { BrandCommissionTier, BrandComplianceOverview } from "@outfiqe/types";

import { formatRupees } from "@/shared/lib/formatRupees";
import { formatNepalDate } from "@/shared/lib/nepalFormatting";

import { ComplianceSection } from "./ComplianceSection";

const describeTierPrice = ({ minPrice, maxPrice }: BrandCommissionTier): string =>
  maxPrice === null
    ? `${formatRupees(minPrice)} and above`
    : `${formatRupees(minPrice)} to ${formatRupees(maxPrice)}`;

const describeTierFee = ({ feeType, flatAmount, ratePercent }: BrandCommissionTier): string =>
  feeType === "FLAT" ? formatRupees(flatAmount ?? 0) : `${ratePercent ?? 0}%`;

export const FeesAndSettlementSection = ({
  commission: { rule, exemptions },
  settlement: { holdDays },
}: Pick<BrandComplianceOverview, "commission" | "settlement">) => {
  const activeExemptions = exemptions.filter(({ isActive }) => isActive);

  return (
    <ComplianceSection
      title="Commission and settlement"
      description="What Outfiqe keeps from each sale, and how long payouts wait."
    >
      {rule ? (
        <>
          <table className="w-full text-left text-sm">
            <caption className="sr-only">Platform commission by item price</caption>
            <thead className="text-muted-foreground">
              <tr>
                <th scope="col" className="py-1 font-medium">
                  Item price
                </th>
                <th scope="col" className="py-1 font-medium">
                  Commission
                </th>
              </tr>
            </thead>
            <tbody>
              {rule.tiers.map((tier) => (
                <tr key={tier.id} className="border-t border-border">
                  <td className="py-1.5">{describeTierPrice(tier)}</td>
                  <td className="py-1.5">{describeTierFee(tier)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-2 text-sm text-muted-foreground">
            Minimum fee per unit: {formatRupees(rule.minimumFeePerUnit)}
          </p>
        </>
      ) : (
        <p className="text-sm text-muted-foreground">No commission rule is set.</p>
      )}
      {activeExemptions.map(({ id, startsAt, endsAt }) => (
        <p key={id} className="mt-1 text-sm text-muted-foreground">
          Commission exemption from {formatNepalDate(startsAt)} to {formatNepalDate(endsAt)}.
        </p>
      ))}
      <p className="mt-2 text-sm text-muted-foreground">Settlement hold: {holdDays} days.</p>
    </ComplianceSection>
  );
};

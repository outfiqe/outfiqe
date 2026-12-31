import { FormBanner } from "@outfiqe/design-system";
import { formatRupees } from "@outfiqe/utils";
import { useId } from "react";

import { MetricRow } from "@/components/MetricParts";

import type { PlatformMargin } from "../api/financialRollupSchemas";

const NOTHING = 0;
const NO_UNKNOWN_PARCELS = 0;
const SINGLE_PARCEL = 1;

type ProfitRow = { label: string; detail: string; amount: number };

const toIncomeRows = ({
  platformFees,
  deliveryIncome,
  codHandlingIncome,
}: PlatformMargin): ProfitRow[] => [
  {
    label: "Platform fees",
    detail: "Our share of what brands sold.",
    amount: platformFees,
  },
  {
    label: "Delivery fees",
    detail: "Paid by shoppers for delivery.",
    amount: deliveryIncome,
  },
  {
    label: "Cash on delivery fees",
    detail: "Handling fee paid by shoppers who pay in cash.",
    amount: codHandlingIncome,
  },
];

const toCostRows = ({
  refundedOrderFees,
  gatewayCosts,
  courierCosts,
  museCommissions,
  buildCommissionsToBrands,
  platformCouponCosts,
  outfiqeCoveredRefunds,
}: PlatformMargin): ProfitRow[] => [
  {
    label: "Delivery and cash fees refunded",
    detail: "Given back to shoppers whose orders were cancelled or returned.",
    amount: refundedOrderFees,
  },
  {
    label: "Payment gateway fees",
    detail:
      "eSewa and Khalti charge on everything the shopper paid, even if the order is cancelled.",
    amount: gatewayCosts,
  },
  {
    label: "Courier fees",
    detail: `${formatRupees(courierCosts.actual)} confirmed by the courier, ${formatRupees(courierCosts.quoted)} quoted, ${formatRupees(courierCosts.standard)} at the standard rate.`,
    amount: courierCosts.total,
  },
  {
    label: "Muse commissions",
    detail: "Earned by muses on their sales.",
    amount: museCommissions,
  },
  {
    label: "Build commissions paid to brands",
    detail: "Brands' share when a sale came from an outfit build.",
    amount: buildCommissionsToBrands,
  },
  {
    label: "Coupons the platform paid for",
    detail: "Discounts we funded, after any that were given back.",
    amount: platformCouponCosts,
  },
  {
    label: "Refunds we covered",
    detail: "Refunded to shoppers without taking it from the brand.",
    amount: outfiqeCoveredRefunds,
  },
];

const describeUnknownCourierCost = (parcelCount: number): string =>
  parcelCount === SINGLE_PARCEL
    ? "Courier cost isn't set for 1 parcel, so it isn't counted."
    : `Courier cost isn't set for ${parcelCount} parcels, so they aren't counted.`;

export const PlatformProfitBreakdown = ({ platformMargin }: { platformMargin: PlatformMargin }) => {
  const { platformProfit, courierCosts } = platformMargin;
  const hasUnknownCourierCost = courierCosts.parcelsWithUnknownCost > NO_UNKNOWN_PARCELS;
  const headingId = useId();

  return (
    <section aria-labelledby={headingId} className="mt-5 border-t border-border pt-4">
      <h3 id={headingId} className="text-sm font-semibold text-foreground">
        What the platform really earns
      </h3>
      <p className="mt-1 text-xs text-muted-foreground">
        Fees and delivery income, minus every cost we carry.
      </p>
      {hasUnknownCourierCost && (
        <FormBanner className="mt-3">
          {describeUnknownCourierCost(courierCosts.parcelsWithUnknownCost)} Set a standard fee on
          the delivery partner to include them.
        </FormBanner>
      )}
      {toIncomeRows(platformMargin).map(({ label, detail, amount }) => (
        <MetricRow key={label} label={label} detail={detail} value={formatRupees(amount)} />
      ))}
      {toCostRows(platformMargin).map(({ label, detail, amount }) => (
        <MetricRow
          key={label}
          label={label}
          detail={detail}
          value={formatRupees(amount === NOTHING ? NOTHING : -amount)}
        />
      ))}
      <MetricRow
        label="Platform profit"
        detail="Income minus costs for the orders above."
        value={formatRupees(platformProfit)}
      />
    </section>
  );
};

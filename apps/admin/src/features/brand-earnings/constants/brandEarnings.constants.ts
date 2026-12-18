import type { BadgeProps } from "@outfiqe/design-system";

import type { BrandEarningsSummary, BrandPayoutStatus } from "../api/brandEarningsSchemas";

export const EARNINGS_SUMMARY_TILES: { key: keyof BrandEarningsSummary; label: string }[] = [
  { key: "totalPayouts", label: "Total earned" },
  { key: "pending", label: "Pending" },
  { key: "available", label: "Available" },
  { key: "withdrawn", label: "Withdrawn" },
  { key: "buildCommissionEarnings", label: "From builds" },
];

export const PAYOUT_STATUS_LABEL: Record<BrandPayoutStatus, string> = {
  PENDING: "Pending",
  AVAILABLE: "Available",
  WITHDRAWN: "Withdrawn",
  VOIDED: "Voided",
};

export const PAYOUT_STATUS_TONE: Record<BrandPayoutStatus, NonNullable<BadgeProps["tone"]>> = {
  PENDING: "neutral",
  AVAILABLE: "positive",
  WITHDRAWN: "positive",
  VOIDED: "negative",
};

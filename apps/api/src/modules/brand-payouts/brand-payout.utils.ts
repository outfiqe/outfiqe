import {
  type CommissionBand,
  computeMarginalPlatformFeeForLine,
  findHighestBandReached,
} from "@outfiqe/utils";

import { BASIS_POINTS_PER_PERCENT, BASIS_POINTS_PER_WHOLE } from "#constants/money.constants.js";
import { type BrandPayoutStatus, type PaymentMethod } from "#generated/prisma/enums.js";

import type {
  BrandCommissionExemptionRecord,
  BrandCommissionExemptionView,
  BrandPayoutView,
  GatewayFeeRateRecord,
  GatewayFeeRateView,
  PlatformCommissionRuleRecord,
  PlatformCommissionRuleView,
  PlatformCommissionTierRecord,
  PlatformCommissionTierView,
} from "./brand-payout.types.js";

const NO_GATEWAY_FEE = 0;
const NO_RATE = 0;

const toCommissionBand = (tier: PlatformCommissionTierRecord): CommissionBand => ({
  minPrice: tier.minPrice,
  maxPrice: tier.maxPrice,
  ratePercentBasisPoints: tier.ratePercentBasisPoints ?? NO_RATE,
});

export const computePlatformFeeForLine = (
  unitPrice: number,
  quantity: number,
  rule: PlatformCommissionRuleRecord,
): { fee: number; tierId: string | null } => {
  const bands = rule.tiers.map(toCommissionBand);
  const highestBandReached = findHighestBandReached(unitPrice, rule.tiers);
  return {
    fee: computeMarginalPlatformFeeForLine(unitPrice, quantity, {
      bands,
      minimumFeePerUnit: rule.minimumFeePerUnit,
    }),
    tierId: highestBandReached?.id ?? null,
  };
};

export const computeGatewayFee = (
  grossAmount: number,
  paymentMethod: PaymentMethod,
  rate: GatewayFeeRateRecord | null,
): number => {
  if (paymentMethod === "COD") return NO_GATEWAY_FEE;
  if (!rate) {
    throw new Error(`No active gateway fee rate configured for ${paymentMethod}.`);
  }
  return Math.round((grossAmount * rate.ratePercentBasisPoints) / BASIS_POINTS_PER_WHOLE);
};

export const toPlatformCommissionTierView = (
  tier: PlatformCommissionTierRecord,
): PlatformCommissionTierView => ({
  id: tier.id,
  minPrice: tier.minPrice,
  maxPrice: tier.maxPrice,
  feeType: tier.feeType,
  flatAmount: tier.flatAmount,
  ratePercent:
    tier.ratePercentBasisPoints === null
      ? null
      : tier.ratePercentBasisPoints / BASIS_POINTS_PER_PERCENT,
});

export const toPlatformCommissionRuleView = (
  rule: PlatformCommissionRuleRecord,
): PlatformCommissionRuleView => ({
  id: rule.id,
  isActive: rule.isActive,
  minimumFeePerUnit: rule.minimumFeePerUnit,
  createdAt: rule.createdAt.toISOString(),
  tiers: rule.tiers.map(toPlatformCommissionTierView),
});

export const toGatewayFeeRateView = (rate: GatewayFeeRateRecord): GatewayFeeRateView => ({
  id: rate.id,
  paymentMethod: rate.paymentMethod,
  ratePercent: rate.ratePercentBasisPoints / BASIS_POINTS_PER_PERCENT,
  isActive: rate.isActive,
  createdAt: rate.createdAt.toISOString(),
});

export const toBrandCommissionExemptionView = (
  row: BrandCommissionExemptionRecord,
): BrandCommissionExemptionView => ({
  id: row.id,
  brandId: row.brandId,
  brandName: row.brandName,
  startsAt: row.startsAt.toISOString(),
  endsAt: row.endsAt.toISOString(),
  reason: row.reason,
  createdAt: row.createdAt.toISOString(),
  revokedAt: row.revokedAt?.toISOString() ?? null,
});

type BrandPayoutRow = {
  id: string;
  grossAmount: number;
  platformFee: number;
  netAmount: number;
  status: BrandPayoutStatus;
  createdAt: Date;
  orderItem: {
    fulfilmentGroupId: string | null;
    platformDiscountAmount: number;
    product: { name: string; imageUrl: string | null };
  };
};

export const toBrandPayoutView = (row: BrandPayoutRow): BrandPayoutView => ({
  id: row.id,
  productName: row.orderItem.product.name,
  imageUrl: row.orderItem.product.imageUrl,
  fulfilmentGroupId: row.orderItem.fulfilmentGroupId,
  grossAmount: row.grossAmount,
  platformFee: row.platformFee,
  netAmount: row.netAmount,
  status: row.status,
  platformFundedDiscountApplied: row.orderItem.platformDiscountAmount > 0,
  createdAt: row.createdAt.toISOString(),
});

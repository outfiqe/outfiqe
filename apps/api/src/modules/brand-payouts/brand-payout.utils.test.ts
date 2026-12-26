import { describe, expect, it } from "vitest";

import { BrandPayoutStatus, PlatformFeeType } from "#generated/prisma/enums.js";

import type {
  BrandCommissionExemptionRecord,
  GatewayFeeRateRecord,
  PlatformCommissionRuleRecord,
  PlatformCommissionTierRecord,
} from "./brand-payout.types.js";
import {
  computeGatewayFee,
  computePlatformFeeForLine,
  toBrandCommissionExemptionView,
  toBrandPayoutView,
  toGatewayFeeRateView,
  toPlatformCommissionRuleView,
  toPlatformCommissionTierView,
} from "./brand-payout.utils.js";

const buildPercentBand = (
  overrides: Partial<PlatformCommissionTierRecord>,
): PlatformCommissionTierRecord => ({
  id: "band-1",
  minPrice: 0,
  maxPrice: null,
  feeType: PlatformFeeType.PERCENT,
  flatAmount: null,
  ratePercentBasisPoints: 500,
  sortOrder: 0,
  ...overrides,
});

const buildTier = (
  overrides: Partial<PlatformCommissionTierRecord>,
): PlatformCommissionTierRecord => ({
  id: "tier-1",
  minPrice: 0,
  maxPrice: null,
  feeType: PlatformFeeType.FLAT,
  flatAmount: 0,
  ratePercentBasisPoints: null,
  sortOrder: 0,
  ...overrides,
});

const buildRule = (
  overrides: Partial<PlatformCommissionRuleRecord> = {},
): PlatformCommissionRuleRecord => ({
  id: "rule-1",
  isActive: true,
  minimumFeePerUnit: 30,
  createdAt: new Date("2026-01-01T00:00:00.000Z"),
  tiers: [
    buildPercentBand({
      id: "band-5pct",
      minPrice: 0,
      maxPrice: 2_000,
      ratePercentBasisPoints: 500,
    }),
    buildPercentBand({
      id: "band-4pct",
      minPrice: 2_000,
      maxPrice: 3_000,
      ratePercentBasisPoints: 400,
    }),
    buildPercentBand({
      id: "band-3pct",
      minPrice: 3_000,
      maxPrice: null,
      ratePercentBasisPoints: 300,
    }),
  ],
  ...overrides,
});

describe("computePlatformFeeForLine", () => {
  it("charges the per-unit fee for every unit on the line", () => {
    expect(computePlatformFeeForLine(900, 2, buildRule())).toEqual({
      fee: 90,
      tierId: "band-5pct",
    });
  });

  it("charges each part of the price its own band's rate and reports the top band reached", () => {
    expect(computePlatformFeeForLine(3_500, 1, buildRule())).toEqual({
      fee: 100 + 40 + 15,
      tierId: "band-3pct",
    });
  });

  it("raises a tiny fee up to the minimum fee per unit", () => {
    expect(computePlatformFeeForLine(400, 3, buildRule()).fee).toBe(90);
  });

  it("never charges more than the item costs", () => {
    expect(computePlatformFeeForLine(20, 1, buildRule()).fee).toBe(20);
  });

  it("reports no band when the rule has none", () => {
    expect(computePlatformFeeForLine(500, 1, buildRule({ tiers: [] })).tierId).toBeNull();
  });
});

const buildRate = (
  paymentMethod: GatewayFeeRateRecord["paymentMethod"],
  ratePercentBasisPoints: number,
): GatewayFeeRateRecord => ({
  id: "rate-1",
  paymentMethod,
  ratePercentBasisPoints,
  isActive: true,
  createdAt: new Date(),
});

describe("computeGatewayFee", () => {
  it("is always 0 for COD regardless of any configured rate", () => {
    expect(computeGatewayFee(10_000, "COD", buildRate("ESEWA", 200))).toBe(0);
    expect(computeGatewayFee(10_000, "COD", null)).toBe(0);
  });

  it("computes eSewa's cut from its own rate", () => {
    expect(computeGatewayFee(1_000, "ESEWA", buildRate("ESEWA", 200))).toBe(20);
  });

  it("computes Khalti's cut from its own rate", () => {
    expect(computeGatewayFee(5_000, "KHALTI", buildRate("KHALTI", 150))).toBe(75);
  });

  it("throws when no active rate is configured for a non-COD method", () => {
    expect(() => computeGatewayFee(1_000, "ESEWA", null)).toThrow();
  });
});

describe("toPlatformCommissionTierView", () => {
  it("converts a percent tier's basis points to a percent", () => {
    const tier = buildTier({ feeType: PlatformFeeType.PERCENT, ratePercentBasisPoints: 250 });
    expect(toPlatformCommissionTierView(tier).ratePercent).toBe(2.5);
  });

  it("leaves ratePercent null for a flat tier with no basis points", () => {
    const tier = buildTier({ feeType: PlatformFeeType.FLAT, ratePercentBasisPoints: null });
    expect(toPlatformCommissionTierView(tier).ratePercent).toBeNull();
  });
});

describe("toPlatformCommissionRuleView", () => {
  it("serializes the rule and maps every tier", () => {
    const rule: PlatformCommissionRuleRecord = {
      id: "rule-1",
      isActive: true,
      minimumFeePerUnit: 30,
      createdAt: new Date("2026-01-01T00:00:00.000Z"),
      tiers: [buildTier({ id: "tier-1" }), buildTier({ id: "tier-2" })],
    };

    const view = toPlatformCommissionRuleView(rule);

    expect(view.minimumFeePerUnit).toBe(30);
    expect(view.createdAt).toBe("2026-01-01T00:00:00.000Z");
    expect(view.tiers.map((tier) => tier.id)).toEqual(["tier-1", "tier-2"]);
  });
});

describe("toGatewayFeeRateView", () => {
  it("converts basis points to a percent and serializes the date", () => {
    const rate = buildRate("ESEWA", 275);
    expect(toGatewayFeeRateView(rate).ratePercent).toBe(2.75);
  });
});

describe("toBrandCommissionExemptionView", () => {
  const baseExemption: BrandCommissionExemptionRecord = {
    id: "exemption-1",
    brandId: "brand-1",
    brandName: "Acme",
    startsAt: new Date("2026-01-01T00:00:00.000Z"),
    endsAt: new Date("2026-02-01T00:00:00.000Z"),
    reason: "Launch promo",
    createdAt: new Date("2026-01-01T00:00:00.000Z"),
    revokedAt: null,
  };

  it("reports a null revokedAt as still active", () => {
    expect(toBrandCommissionExemptionView(baseExemption).revokedAt).toBeNull();
  });

  it("serializes revokedAt once the exemption has been revoked", () => {
    const revokedAt = new Date("2026-01-15T00:00:00.000Z");
    expect(toBrandCommissionExemptionView({ ...baseExemption, revokedAt }).revokedAt).toBe(
      revokedAt.toISOString(),
    );
  });
});

describe("toBrandPayoutView", () => {
  it("flattens the order item's product into the payout view", () => {
    const view = toBrandPayoutView({
      id: "payout-1",
      grossAmount: 1_000,
      platformFee: 30,
      netAmount: 970,
      status: BrandPayoutStatus.AVAILABLE,
      createdAt: new Date("2026-01-01T00:00:00.000Z"),
      orderItem: {
        fulfilmentGroupId: "group-1",
        platformDiscountAmount: 0,
        product: { name: "Jacket", imageUrl: "jacket.png" },
      },
    });

    expect(view).toEqual({
      id: "payout-1",
      productName: "Jacket",
      imageUrl: "jacket.png",
      fulfilmentGroupId: "group-1",
      grossAmount: 1_000,
      platformFee: 30,
      netAmount: 970,
      status: BrandPayoutStatus.AVAILABLE,
      platformFundedDiscountApplied: false,
      createdAt: "2026-01-01T00:00:00.000Z",
    });
  });

  it("flags the payout as platform-funded when the order item carried a coupon discount", () => {
    const view = toBrandPayoutView({
      id: "payout-2",
      grossAmount: 1_000,
      platformFee: 30,
      netAmount: 970,
      status: BrandPayoutStatus.AVAILABLE,
      createdAt: new Date("2026-01-01T00:00:00.000Z"),
      orderItem: {
        fulfilmentGroupId: null,
        platformDiscountAmount: 150,
        product: { name: "Jacket", imageUrl: "jacket.png" },
      },
    });

    expect(view.platformFundedDiscountApplied).toBe(true);
  });
});

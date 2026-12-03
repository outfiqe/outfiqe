import { describe, expect, it } from "vitest";

import { createPlatformCommissionRuleSchema } from "./brand-payout.schemas.js";

const VALID_BANDS = [
  { minPrice: 0, maxPrice: 2_000, ratePercent: 5 },
  { minPrice: 2_000, maxPrice: null, ratePercent: 4 },
];

describe("createPlatformCommissionRuleSchema", () => {
  it("accepts contiguous bands ending open-ended and defaults the minimum fee to zero", () => {
    const parsed = createPlatformCommissionRuleSchema.safeParse({ tiers: VALID_BANDS });

    expect(parsed.success).toBe(true);
    expect(parsed.data?.minimumFeePerUnit).toBe(0);
    expect(parsed.data?.tiers[0]?.feeType).toBe("PERCENT");
  });

  it("accepts a minimum fee per unit", () => {
    const parsed = createPlatformCommissionRuleSchema.safeParse({
      tiers: VALID_BANDS,
      minimumFeePerUnit: 30,
    });

    expect(parsed.data?.minimumFeePerUnit).toBe(30);
  });

  it("rejects a gap between bands", () => {
    const parsed = createPlatformCommissionRuleSchema.safeParse({
      tiers: [
        { minPrice: 0, maxPrice: 1_000, ratePercent: 5 },
        { minPrice: 1_500, maxPrice: null, ratePercent: 4 },
      ],
    });

    expect(parsed.success).toBe(false);
  });

  it("rejects overlapping bands", () => {
    const parsed = createPlatformCommissionRuleSchema.safeParse({
      tiers: [
        { minPrice: 0, maxPrice: 1_500, ratePercent: 5 },
        { minPrice: 1_000, maxPrice: null, ratePercent: 4 },
      ],
    });

    expect(parsed.success).toBe(false);
  });

  it("rejects bands that do not start at zero", () => {
    const parsed = createPlatformCommissionRuleSchema.safeParse({
      tiers: [{ minPrice: 100, maxPrice: null, ratePercent: 5 }],
    });

    expect(parsed.success).toBe(false);
  });

  it("rejects a last band that is not open-ended", () => {
    const parsed = createPlatformCommissionRuleSchema.safeParse({
      tiers: [{ minPrice: 0, maxPrice: 1_000, ratePercent: 5 }],
    });

    expect(parsed.success).toBe(false);
  });

  it("rejects a flat-fee band", () => {
    const parsed = createPlatformCommissionRuleSchema.safeParse({
      tiers: [{ minPrice: 0, maxPrice: null, feeType: "FLAT", ratePercent: 5 }],
    });

    expect(parsed.success).toBe(false);
  });

  it("rejects a rate above 100 percent", () => {
    const parsed = createPlatformCommissionRuleSchema.safeParse({
      tiers: [{ minPrice: 0, maxPrice: null, ratePercent: 101 }],
    });

    expect(parsed.success).toBe(false);
  });

  it("rejects a negative minimum fee", () => {
    const parsed = createPlatformCommissionRuleSchema.safeParse({
      tiers: VALID_BANDS,
      minimumFeePerUnit: -1,
    });

    expect(parsed.success).toBe(false);
  });
});

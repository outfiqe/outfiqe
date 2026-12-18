import { describe, expect, it } from "vitest";

import {
  computeMarginalPlatformFeeForLine,
  computeMarginalPlatformFeePerUnit,
  findHighestBandReached,
  type MarginalCommissionRule,
} from "./index";

const STARTING_RULE: MarginalCommissionRule = {
  minimumFeePerUnit: 30,
  bands: [
    { minPrice: 0, maxPrice: 2000, ratePercentBasisPoints: 500 },
    { minPrice: 2000, maxPrice: 3000, ratePercentBasisPoints: 400 },
    { minPrice: 3000, maxPrice: 5000, ratePercentBasisPoints: 350 },
    { minPrice: 5000, maxPrice: null, ratePercentBasisPoints: 300 },
  ],
};

describe("computeMarginalPlatformFeePerUnit", () => {
  it.each([
    [900, 45],
    [2000, 100],
    [2001, 100],
    [2500, 120],
    [5000, 210],
    [10000, 360],
  ])("charges %i a fee of %i", (unitPrice, expectedFee) => {
    expect(computeMarginalPlatformFeePerUnit(unitPrice, STARTING_RULE)).toBe(expectedFee);
  });

  it("raises a small band fee up to the minimum fee", () => {
    expect(computeMarginalPlatformFeePerUnit(400, STARTING_RULE)).toBe(30);
  });

  it("never charges more than the item price", () => {
    expect(computeMarginalPlatformFeePerUnit(20, STARTING_RULE)).toBe(20);
  });

  it("charges nothing for a free item", () => {
    expect(computeMarginalPlatformFeePerUnit(0, STARTING_RULE)).toBe(0);
  });

  it("charges only the band fee when no minimum is set", () => {
    expect(computeMarginalPlatformFeePerUnit(100, { ...STARTING_RULE, minimumFeePerUnit: 0 })).toBe(
      5,
    );
  });
});

describe("computeMarginalPlatformFeeForLine", () => {
  it("multiplies the per-unit fee by the quantity", () => {
    expect(computeMarginalPlatformFeeForLine(900, 2, STARTING_RULE)).toBe(90);
  });

  it("rounds each unit before multiplying", () => {
    expect(computeMarginalPlatformFeeForLine(2001, 3, STARTING_RULE)).toBe(300);
  });
});

describe("findHighestBandReached", () => {
  it("returns the first band for a price inside it", () => {
    expect(findHighestBandReached(900, STARTING_RULE.bands)?.minPrice).toBe(0);
  });

  it("stays in the lower band at an exact band edge", () => {
    expect(findHighestBandReached(2000, STARTING_RULE.bands)?.minPrice).toBe(0);
  });

  it("returns the open-ended band for a high price", () => {
    expect(findHighestBandReached(10000, STARTING_RULE.bands)?.minPrice).toBe(5000);
  });

  it("returns null when there are no bands", () => {
    expect(findHighestBandReached(100, [])).toBeNull();
  });
});

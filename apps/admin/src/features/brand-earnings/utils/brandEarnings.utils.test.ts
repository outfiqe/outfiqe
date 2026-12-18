import { describe, expect, it } from "vitest";

import type { BrandPayout } from "../api/brandEarningsSchemas";
import { describePayoutBreakdown } from "./brandEarnings.utils";

describe("describePayoutBreakdown", () => {
  it("shows the sale price, the Outfiqe fee and what the brand earns", () => {
    const payout: BrandPayout = {
      id: "p-1",
      productName: "Linen shirt",
      grossAmount: 2000,
      platformFee: 200,
      netAmount: 1800,
      status: "AVAILABLE",
      platformFundedDiscountApplied: false,
      createdAt: "2026-12-01T00:00:00.000Z",
    };

    expect(describePayoutBreakdown(payout)).toBe(
      "Sold for Rs. 2,000 · Outfiqe fee Rs. 200 · You earn Rs. 1,800",
    );
  });
});

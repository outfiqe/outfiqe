import { describe, expect, it } from "vitest";

import type { TierRowState } from "../schemas/ladder.schema";
import { buildFeePreviewRows } from "./feePreview.utils";

const band = (overrides: Partial<TierRowState>): TierRowState => ({
  key: "band",
  minPrice: "0",
  maxPrice: "",
  ratePercent: "5",
  ...overrides,
});

const STARTING_BANDS = [
  band({ key: "a", minPrice: "0", maxPrice: "2000", ratePercent: "5" }),
  band({ key: "b", minPrice: "2000", maxPrice: "3000", ratePercent: "4" }),
  band({ key: "c", minPrice: "3000", maxPrice: "5000", ratePercent: "3.5" }),
  band({ key: "d", minPrice: "5000", maxPrice: "", ratePercent: "3" }),
];

describe("buildFeePreviewRows", () => {
  it("shows the fee and the brand's share for each sample price", () => {
    expect(buildFeePreviewRows(STARTING_BANDS, "30")).toEqual([
      { unitPrice: 900, platformFee: 45, brandShare: 855 },
      { unitPrice: 2_000, platformFee: 100, brandShare: 1_900 },
      { unitPrice: 5_000, platformFee: 210, brandShare: 4_790 },
      { unitPrice: 10_000, platformFee: 360, brandShare: 9_640 },
    ]);
  });

  it("applies the minimum fee", () => {
    const rows = buildFeePreviewRows([band({ ratePercent: "1" })], "100");

    expect(rows?.[0]).toEqual({ unitPrice: 900, platformFee: 100, brandShare: 800 });
  });

  it("shows nothing while the bands have a mistake", () => {
    expect(buildFeePreviewRows([band({ ratePercent: "" })], "30")).toBeNull();
    expect(buildFeePreviewRows([band({ maxPrice: "500" })], "30")).toBeNull();
  });

  it("shows nothing while the minimum fee is not a whole number", () => {
    expect(buildFeePreviewRows(STARTING_BANDS, "")).toBeNull();
    expect(buildFeePreviewRows(STARTING_BANDS, "2.5")).toBeNull();
  });
});

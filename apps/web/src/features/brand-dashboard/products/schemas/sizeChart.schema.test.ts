import { describe, expect, it } from "vitest";

import { fitRangeDraftSchema } from "./sizeChart.schema";

const MEDIUM_DRAFT = {
  minHeightCm: "160",
  maxHeightCm: "170",
  minWeightKg: "55",
  maxWeightKg: "65",
};

describe("fitRangeDraftSchema", () => {
  it("reports the row's problem as its validation message", () => {
    const result = fitRangeDraftSchema.safeParse({ ...MEDIUM_DRAFT, minHeightCm: "" });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toBe(
      "Fill in all four numbers, or leave them all empty.",
    );
  });
});

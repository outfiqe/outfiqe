import { describe, expect, it } from "vitest";

import { clearFitRanges, toFitTypeSlugs, toSizeInputs, toSizeRows } from "./productSizes.utils";

const standard = { id: "ss-1", name: "Tops", labels: [{ id: "l-s", label: "S" }] };
const chartedRange = {
  minHeightCm: "160",
  maxHeightCm: "170",
  minWeightKg: "55",
  maxWeightKg: "65",
};
const chartedRows = toSizeRows(standard).map((row) => ({ ...row, fitRange: chartedRange }));

describe("product size helpers", () => {
  it("offers every size of the standard with no stock and no chart yet", () => {
    expect(toSizeRows(standard)).toMatchObject([
      { standardLabelId: "l-s", label: "S", isOffered: true, stock: "0" },
    ]);
    expect(toSizeRows(undefined)).toEqual([]);
  });

  it("sends a fit range only where the type takes one", () => {
    expect(toSizeInputs(chartedRows, true)[0]?.fitRange).toEqual({
      minHeightCm: 160,
      maxHeightCm: 170,
      minWeightKg: 55,
      maxWeightKg: 65,
    });
    expect(toSizeInputs(chartedRows, false)).toEqual([{ standardLabelId: "l-s", stock: 0 }]);
  });

  it("clears typed ranges", () => {
    expect(clearFitRanges(chartedRows)[0]?.fitRange.minHeightCm).toBe("");
  });

  it("lists the types that take a size chart", () => {
    expect([
      ...toFitTypeSlugs([
        { id: "t-1", slug: "shirt", label: "Shirt", supportsFitRanges: true },
        { id: "t-2", slug: "bag", label: "Bag", supportsFitRanges: false },
      ]),
    ]).toEqual(["shirt"]);
    expect(toFitTypeSlugs().size).toBe(0);
  });
});

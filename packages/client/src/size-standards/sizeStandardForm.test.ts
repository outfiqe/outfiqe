import { describe, expect, it } from "vitest";

import {
  containsSizeLabel,
  hasRepeatedSizeLabels,
  moveSizeLabel,
  SIZE_LABEL_MOVE_STEP,
  SIZE_STANDARD_LIMIT,
  sizeStandardFormSchema,
  summarizeSizeLabels,
} from "./sizeStandardForm";

describe("containsSizeLabel", () => {
  it("ignores case and surrounding spaces", () => {
    expect(containsSizeLabel(["XL", "M"], " xl ")).toBe(true);
    expect(containsSizeLabel(["XL", "M"], "S")).toBe(false);
  });
});

describe("hasRepeatedSizeLabels", () => {
  it("spots a size typed twice in different cases", () => {
    expect(hasRepeatedSizeLabels(["M", "m"])).toBe(true);
    expect(hasRepeatedSizeLabels(["S", "M", "L"])).toBe(false);
    expect(hasRepeatedSizeLabels([])).toBe(false);
  });
});

describe("moveSizeLabel", () => {
  const { EARLIER, LATER } = SIZE_LABEL_MOVE_STEP;

  it("moves a size one place earlier or later", () => {
    expect(moveSizeLabel(["S", "M", "L"], 1, EARLIER)).toEqual(["M", "S", "L"]);
    expect(moveSizeLabel(["S", "M", "L"], 1, LATER)).toEqual(["S", "L", "M"]);
  });

  it("leaves the order alone at either end of the list", () => {
    expect(moveSizeLabel(["S", "M"], 0, EARLIER)).toEqual(["S", "M"]);
    expect(moveSizeLabel(["S", "M"], 1, LATER)).toEqual(["S", "M"]);
  });

  it("leaves the order alone for an unknown position", () => {
    expect(moveSizeLabel(["S"], 4, EARLIER)).toEqual(["S"]);
  });
});

describe("summarizeSizeLabels", () => {
  it("joins the sizes in order", () => {
    expect(summarizeSizeLabels([{ label: "S" }, { label: "M" }])).toBe("S · M");
  });
});

describe("sizeStandardFormSchema", () => {
  const { NAME_MAX_LENGTH, LABEL_MAX_LENGTH, MAX_SIZES } = SIZE_STANDARD_LIMIT;
  const buildLabels = (count: number) =>
    Array.from({ length: count }, (_unused, size) => `${size}`);

  it("accepts a name and sizes at their limits, trimmed", () => {
    const longestLabel = "L".repeat(LABEL_MAX_LENGTH);
    const labels = [longestLabel, ...buildLabels(MAX_SIZES - 1)];

    expect(
      sizeStandardFormSchema.parse({ name: ` ${"N".repeat(NAME_MAX_LENGTH)} `, labels }),
    ).toEqual({ name: "N".repeat(NAME_MAX_LENGTH), labels });
  });

  it.each([
    ["no name", { name: " ", labels: ["M"] }],
    ["a name that is too long", { name: "N".repeat(NAME_MAX_LENGTH + 1), labels: ["M"] }],
    ["no sizes", { name: "Tops", labels: [] }],
    ["a size that is too long", { name: "Tops", labels: ["L".repeat(LABEL_MAX_LENGTH + 1)] }],
    ["too many sizes", { name: "Tops", labels: buildLabels(MAX_SIZES + 1) }],
    ["a repeated size", { name: "Tops", labels: ["M", "m"] }],
  ])("refuses %s", (_reason, sizeStandard) => {
    expect(sizeStandardFormSchema.safeParse(sizeStandard).success).toBe(false);
  });
});

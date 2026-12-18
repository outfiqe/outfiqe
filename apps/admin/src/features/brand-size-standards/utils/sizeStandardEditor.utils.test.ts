import { describe, expect, it } from "vitest";

import { MOVE_STEP } from "../constants/sizeStandards.constants";
import {
  containsLabel,
  hasRepeatedLabels,
  moveLabel,
  summarizeLabels,
} from "./sizeStandardEditor.utils";

describe("containsLabel", () => {
  it("ignores case and surrounding spaces", () => {
    expect(containsLabel(["XL", "M"], " xl ")).toBe(true);
    expect(containsLabel(["XL", "M"], "S")).toBe(false);
  });
});

describe("hasRepeatedLabels", () => {
  it("spots a size typed twice in different cases", () => {
    expect(hasRepeatedLabels(["M", "m"])).toBe(true);
    expect(hasRepeatedLabels(["S", "M", "L"])).toBe(false);
    expect(hasRepeatedLabels([])).toBe(false);
  });
});

describe("moveLabel", () => {
  it("moves a size one place earlier or later", () => {
    expect(moveLabel(["S", "M", "L"], 1, MOVE_STEP.EARLIER)).toEqual(["M", "S", "L"]);
    expect(moveLabel(["S", "M", "L"], 1, MOVE_STEP.LATER)).toEqual(["S", "L", "M"]);
  });

  it("leaves the order alone at either end of the list", () => {
    expect(moveLabel(["S", "M"], 0, MOVE_STEP.EARLIER)).toEqual(["S", "M"]);
    expect(moveLabel(["S", "M"], 1, MOVE_STEP.LATER)).toEqual(["S", "M"]);
  });

  it("leaves the order alone for an unknown position", () => {
    expect(moveLabel(["S"], 4, MOVE_STEP.EARLIER)).toEqual(["S"]);
  });
});

describe("summarizeLabels", () => {
  it("joins the sizes in order", () => {
    expect(summarizeLabels([{ label: "S" }, { label: "M" }])).toBe("S · M");
  });
});

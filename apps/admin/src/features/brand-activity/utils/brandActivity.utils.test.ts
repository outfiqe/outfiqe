import { describe, expect, it } from "vitest";

import {
  describeRefusedAttempt,
  formatChangeValue,
  toActivityActionLabel,
  toAreaLabel,
  toChangeFieldLabel,
} from "./brandActivity.utils";

describe("brand activity labels", () => {
  it("turns an action code into plain words", () => {
    expect(toActivityActionLabel("PRODUCT_PRICE_CHANGED")).toBe("Product price changed");
  });

  it("names a known area and spaces out an unknown one", () => {
    expect(toAreaLabel("pickupLocations")).toBe("Pickup locations");
    expect(toAreaLabel("new_area")).toBe("New area");
  });

  it("names a changed field from its camel-case key", () => {
    expect(toChangeFieldLabel("countryOfOrigin")).toBe("Country of origin");
  });
});

describe("formatChangeValue", () => {
  it("shows an empty value as none", () => {
    expect(formatChangeValue(null)).toBe("none");
    expect(formatChangeValue("")).toBe("none");
  });

  it("prints scalars as they are", () => {
    expect(formatChangeValue(2500)).toBe("2500");
    expect(formatChangeValue(false)).toBe("false");
    expect(formatChangeValue("Cotton")).toBe("Cotton");
  });

  it("prints a list or object as JSON", () => {
    expect(formatChangeValue(["a", "b"])).toBe('["a","b"]');
  });
});

describe("describeRefusedAttempt", () => {
  it("explains the two special markers", () => {
    expect(describeRefusedAttempt("self_dealing")).toContain("own order");
    expect(describeRefusedAttempt("owner_only")).toContain("brand owner");
  });

  it("names the permission that was refused", () => {
    expect(describeRefusedAttempt("products:edit")).toBe("was refused: products:edit");
  });

  it("handles a refusal with no recorded permission", () => {
    expect(describeRefusedAttempt(null)).toBe("was refused");
  });
});

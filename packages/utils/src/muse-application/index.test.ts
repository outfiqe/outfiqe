import { describe, expect, it } from "vitest";

import { MUSE_SOCIAL_PLATFORM, MUSE_SOCIAL_PLATFORM_LABELS, MUSE_STYLE_INTERESTS } from "./index";

describe("MUSE_STYLE_INTERESTS", () => {
  it("lists every style interest value once", () => {
    const styleInterestValues = MUSE_STYLE_INTERESTS.map(({ value }) => value);
    expect(new Set(styleInterestValues).size).toBe(styleInterestValues.length);
  });
});

describe("MUSE_SOCIAL_PLATFORM_LABELS", () => {
  it("labels every social platform a legacy application can carry", () => {
    expect(Object.keys(MUSE_SOCIAL_PLATFORM_LABELS).sort()).toEqual(
      Object.values(MUSE_SOCIAL_PLATFORM).sort(),
    );
  });
});

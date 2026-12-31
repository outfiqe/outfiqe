import { describe, expect, it } from "vitest";

import { HERO_FOCUS, isStatementTitle, splitHeroTitle, toFocusObjectPosition } from "./index";

describe("toFocusObjectPosition", () => {
  it("writes the focus point as a CSS object position", () => {
    expect(toFocusObjectPosition({ focusX: 62, focusY: HERO_FOCUS.MIN })).toBe("62% 0%");
  });
});

describe("splitHeroTitle", () => {
  it("separates the first line from the rest", () => {
    expect(splitHeroTitle("Dress\nDifferent.")).toEqual({
      firstLine: "Dress",
      otherLines: "Different.",
    });
  });

  it("keeps later line breaks", () => {
    expect(splitHeroTitle("One\nTwo\nThree").otherLines).toBe("Two\nThree");
  });

  it("has no other lines for a one-line title", () => {
    expect(splitHeroTitle("Winter")).toEqual({ firstLine: "Winter", otherLines: "" });
  });
});

describe("isStatementTitle", () => {
  it.each(["Dress\nDifferent.", "Winter", "Twelve chars"])(
    "sets %j in the largest size",
    (title) => {
      expect(isStatementTitle(title)).toBe(true);
    },
  );

  it.each(["Shop the\nlooks you scroll", "One\nTwo\nThree", "Thirteen char"])(
    "sets %j in the smaller size so it fits",
    (title) => {
      expect(isStatementTitle(title)).toBe(false);
    },
  );
});

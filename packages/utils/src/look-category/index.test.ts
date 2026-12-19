import { describe, expect, it } from "vitest";

import { LOOK_CATEGORY_LABEL, LOOK_CATEGORY_VALUES } from "./index";

describe("look-category", () => {
  it("has a label for every category", () => {
    expect(Object.keys(LOOK_CATEGORY_LABEL).sort()).toEqual([...LOOK_CATEGORY_VALUES].sort());
    for (const category of LOOK_CATEGORY_VALUES) {
      expect(LOOK_CATEGORY_LABEL[category]).toBeTruthy();
    }
  });
});

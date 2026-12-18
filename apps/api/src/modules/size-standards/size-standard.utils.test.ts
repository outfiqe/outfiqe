import { describe, expect, it } from "vitest";

import { toSizeStandardActivityState } from "./size-standard.utils.js";

describe("toSizeStandardActivityState", () => {
  it("keeps the name and lists the size labels in order", () => {
    const state = toSizeStandardActivityState({
      name: "Letter",
      labels: [
        { id: "label-1", label: "S" },
        { id: "label-2", label: "M" },
      ],
    });

    expect(state).toEqual({ name: "Letter", labels: ["S", "M"] });
  });
});

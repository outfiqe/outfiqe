import { describe, expect, it } from "vitest";

import { describeShelfInstruction } from "./shelfInstruction.utils";

const shelf = { isInUse: true, spotNumber: 4, bagsAtHub: 2, bagsExpected: 3 };

describe("describeShelfInstruction", () => {
  it("says where to put the bag and how many are here", () => {
    expect(describeShelfInstruction(shelf)).toBe("Put it on shelf 4. 2 of 3 bags are here.");
  });

  it("reads naturally when only the first bag is here", () => {
    expect(describeShelfInstruction({ ...shelf, bagsAtHub: 1 })).toBe(
      "Put it on shelf 4. 1 of 3 bags is here.",
    );
  });

  it("says the order is ready once every bag is here", () => {
    expect(describeShelfInstruction({ ...shelf, bagsAtHub: 3 })).toBe(
      "Put it on shelf 4. All 3 bags are here. Ready to inspect and pack.",
    );
  });

  it("names a one-bag order", () => {
    expect(describeShelfInstruction({ ...shelf, bagsAtHub: 1, bagsExpected: 1 })).toBe(
      "Put it on shelf 4. This is the order's only bag. Ready to inspect and pack.",
    );
  });

  it("asks to keep the bags together when no spot is free", () => {
    expect(describeShelfInstruction({ ...shelf, spotNumber: null })).toBe(
      "No shelf spot is free. Keep this bag with the order's other bags.",
    );
  });

  it("says nothing at a hub that doesn't use shelf spots", () => {
    expect(describeShelfInstruction({ ...shelf, isInUse: false, spotNumber: null })).toBeNull();
  });

  it("says nothing when the order has no bag waiting to be packed", () => {
    expect(describeShelfInstruction({ ...shelf, spotNumber: null, bagsAtHub: 0 })).toBeNull();
  });
});

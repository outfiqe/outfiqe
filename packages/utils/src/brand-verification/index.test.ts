import { describe, expect, it } from "vitest";

import { findBusinessDetailsGap } from "./index";

describe("findBusinessDetailsGap", () => {
  it.each([
    ["nothing is known yet", undefined, null],
    ["no details were added", { verification: null }, "NOT_ADDED"],
    ["the details were sent back", { verification: { status: "REJECTED" } }, "SENT_BACK"],
    ["the details are in review", { verification: { status: "SUBMITTED" } }, null],
    ["the details are verified", { verification: { status: "VERIFIED" } }, null],
  ])("when %s", (_situation, overview, expected) => {
    expect(findBusinessDetailsGap(overview)).toBe(expected);
  });
});

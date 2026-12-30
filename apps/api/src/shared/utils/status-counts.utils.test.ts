import { describe, expect, it } from "vitest";

import { toStatusCounts } from "./status-counts.utils.js";

const NONE_BY_STATUS = { OPEN: 0, CLOSED: 0 };

describe("toStatusCounts", () => {
  it("fills in the grouped counts and keeps zero for statuses with no rows", () => {
    expect(toStatusCounts(NONE_BY_STATUS, [{ status: "OPEN", _count: { _all: 3 } }])).toEqual({
      OPEN: 3,
      CLOSED: 0,
    });
  });

  it("leaves the empty counts untouched", () => {
    toStatusCounts(NONE_BY_STATUS, [{ status: "CLOSED", _count: { _all: 2 } }]);

    expect(NONE_BY_STATUS).toEqual({ OPEN: 0, CLOSED: 0 });
  });
});

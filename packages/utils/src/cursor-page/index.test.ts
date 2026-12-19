import { describe, expect, it } from "vitest";

import { getNextCursorPageParam } from "./index";

describe("getNextCursorPageParam", () => {
  it("returns the cursor of the next page", () => {
    expect(getNextCursorPageParam({ nextCursor: "cursor-2" })).toBe("cursor-2");
  });

  it("stops paging when the last page has no next cursor", () => {
    expect(getNextCursorPageParam({ nextCursor: null })).toBeUndefined();
  });

  it("stops paging when the last page is missing", () => {
    expect(getNextCursorPageParam(undefined)).toBeUndefined();
    expect(getNextCursorPageParam(null)).toBeUndefined();
  });
});

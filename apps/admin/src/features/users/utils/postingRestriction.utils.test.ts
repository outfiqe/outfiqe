import { describe, expect, it } from "vitest";

import { isPostingRestricted } from "./postingRestriction.utils";

const NOW = new Date("2026-12-19T00:00:00.000Z");

describe("isPostingRestricted", () => {
  it("is false when there is no restriction", () => {
    expect(isPostingRestricted(null, NOW)).toBe(false);
  });

  it("is true while the restriction end is in the future", () => {
    expect(isPostingRestricted("2026-12-20T00:00:00.000Z", NOW)).toBe(true);
  });

  it("is false once the restriction end has passed", () => {
    expect(isPostingRestricted("2026-12-18T00:00:00.000Z", NOW)).toBe(false);
  });
});

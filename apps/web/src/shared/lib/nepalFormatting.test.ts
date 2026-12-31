import { describe, expect, it } from "vitest";

import { formatNepalDateTime } from "./nepalFormatting";

describe("formatNepalDateTime", () => {
  it("shows the time in Nepal, not the viewer's time zone", () => {
    expect(formatNepalDateTime("2026-09-30T06:15:00.000Z", "en")).toContain("12:00");
  });
});

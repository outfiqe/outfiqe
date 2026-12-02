import { describe, expect, it } from "vitest";

import { getBrandApplicationErrorMessage } from "./errors";

describe("getBrandApplicationErrorMessage", () => {
  it("tells the applicant to wait after too many applications", () => {
    expect(getBrandApplicationErrorMessage("RATE_LIMITED")).toContain("try again tomorrow");
  });

  it("falls back for an unknown code", () => {
    expect(getBrandApplicationErrorMessage("SOMETHING_ELSE")).toContain("couldn't send");
  });
});

import { describe, expect, it } from "vitest";

import { getBrandApplicationErrorMessage } from "./errors";

describe("getBrandApplicationErrorMessage", () => {
  it("tells the applicant a pickup city we do not deliver to", () => {
    expect(getBrandApplicationErrorMessage("LOCATION_NOT_DELIVERABLE")).toContain(
      "do not deliver to that city",
    );
  });

  it("falls back for an unknown code", () => {
    expect(getBrandApplicationErrorMessage("SOMETHING_ELSE")).toContain("couldn't send");
  });
});

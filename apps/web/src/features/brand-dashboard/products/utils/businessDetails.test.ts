import type { BrandComplianceOverview } from "@outfiqe/types";
import { describe, expect, it } from "vitest";

import { ApiClientError } from "@/shared/lib/apiClient";

import { findBusinessDetailsGap, isMissingBusinessDetailsError } from "./businessDetails";

const overviewWith = (verification: { status: string } | null) =>
  ({ verification }) as BrandComplianceOverview;

describe("findBusinessDetailsGap", () => {
  it.each([
    ["nothing is known yet", undefined, null],
    ["no details were added", overviewWith(null), "NOT_ADDED"],
    ["the details were sent back", overviewWith({ status: "REJECTED" }), "SENT_BACK"],
    ["the details are in review", overviewWith({ status: "SUBMITTED" }), null],
    ["the details are verified", overviewWith({ status: "VERIFIED" }), null],
  ])("when %s", (_situation, overview, expected) => {
    expect(findBusinessDetailsGap(overview)).toBe(expected);
  });
});

describe("isMissingBusinessDetailsError", () => {
  it("recognises only the business details error", () => {
    const missing = new ApiClientError("Add them", "BUSINESS_DETAILS_REQUIRED", 403);
    const other = new ApiClientError("No", "FORBIDDEN", 403);

    expect(isMissingBusinessDetailsError(missing)).toBe(true);
    expect(isMissingBusinessDetailsError(other)).toBe(false);
    expect(isMissingBusinessDetailsError(new Error("offline"))).toBe(false);
  });
});

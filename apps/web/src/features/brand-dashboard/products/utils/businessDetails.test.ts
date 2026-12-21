import { describe, expect, it } from "vitest";

import { ApiClientError } from "@/shared/lib/apiClient";

import { isMissingBusinessDetailsError } from "./businessDetails";

describe("isMissingBusinessDetailsError", () => {
  it("recognises only the business details error", () => {
    const missing = new ApiClientError("Add them", "BUSINESS_DETAILS_REQUIRED", 403);
    const other = new ApiClientError("No", "FORBIDDEN", 403);

    expect(isMissingBusinessDetailsError(missing)).toBe(true);
    expect(isMissingBusinessDetailsError(other)).toBe(false);
    expect(isMissingBusinessDetailsError(new Error("offline"))).toBe(false);
  });
});

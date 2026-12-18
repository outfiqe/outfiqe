import { describe, expect, it } from "vitest";

import { ApiClientError } from "@/lib/apiClient";

import { getBrandActionErrorMessage } from "./brandErrorMessage.utils";

describe("getBrandActionErrorMessage", () => {
  it("explains a self-dealing refusal in plain words", () => {
    const error = new ApiClientError("You can't act on your own order", "BRAND_SELF_DEALING");

    expect(getBrandActionErrorMessage(error)).toBe("You can't handle your own order.");
  });

  it("explains a refused permission", () => {
    const error = new ApiClientError("Nope", "BRAND_PERMISSION_DENIED");

    expect(getBrandActionErrorMessage(error)).toBe("Your role doesn't allow you to do this.");
  });

  it("falls back to the server message for any other API error", () => {
    const error = new ApiClientError("Stock can't go below zero", "VALIDATION_ERROR");

    expect(getBrandActionErrorMessage(error)).toBe("Stock can't go below zero");
  });

  it("falls back to a generic message for an unknown failure", () => {
    expect(getBrandActionErrorMessage(new Error("boom"))).toBe(
      "Something went wrong. Please try again.",
    );
  });
});

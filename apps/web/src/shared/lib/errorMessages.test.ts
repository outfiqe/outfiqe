import { HeicConversionError } from "@outfiqe/components/heic-image";
import { describe, expect, it } from "vitest";

import { ApiClientError } from "@/shared/lib/apiClient";
import { getErrorMessage } from "@/shared/lib/errorMessages";

describe("getErrorMessage", () => {
  it("surfaces a HEIC conversion failure with its own guidance", () => {
    expect(getErrorMessage(new HeicConversionError(new Error("libheif")))).toMatch(/JPEG or PNG/);
  });

  it("maps a known API error code to a generic message", () => {
    expect(getErrorMessage(new ApiClientError("raw detail", "RATE_LIMITED"))).toBe(
      "Too many attempts. Please wait a moment and try again.",
    );
  });

  it.each([
    ["STAFF_OWN_BRAND_PURCHASE", "You can't buy from a brand you work for."],
    ["STAFF_OWN_BRAND_SWAP", "You can't swap in items from a brand you work for."],
  ])("explains the %s refusal in plain words", (code, sentence) => {
    expect(getErrorMessage(new ApiClientError("raw detail", code))).toBe(sentence);
  });

  it("prefers the backend message for feature-specific API errors", () => {
    expect(
      getErrorMessage(new ApiClientError("That size just sold out", "PRODUCT_OUT_OF_STOCK")),
    ).toBe("That size just sold out");
  });

  it("falls back to a safe generic message for unknown errors", () => {
    expect(getErrorMessage(new Error("stack trace leak"))).toBe(
      "Something went wrong. Please try again.",
    );
  });
});

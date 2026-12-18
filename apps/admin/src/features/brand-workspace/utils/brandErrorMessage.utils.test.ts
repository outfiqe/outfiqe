import { describe, expect, it } from "vitest";

import { ApiClientError } from "@/lib/apiClient";

import { getBrandActionErrorMessage, getBrandStaffErrorMessage } from "./brandErrorMessage.utils";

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

describe("getBrandStaffErrorMessage", () => {
  it.each([
    ["BRAND_OWNER_ONLY", "Only the brand owner can manage staff and roles."],
    [
      "EMAIL_NOT_ELIGIBLE",
      "That email can't be added as staff. Staff need a regular Outfiqe shopper account, so use their personal email.",
    ],
    [
      "INVITE_NEEDS_SHOPPER_ACCOUNT",
      "This invite needs a regular Outfiqe shopper account. Ask the brand owner to send it to your personal email.",
    ],
    [
      "SEAT_LIMIT_REACHED",
      "Every staff seat is in use. Remove someone or revoke a pending invite to free a seat.",
    ],
    ["TARGET_OWNER_NOT_ELIGIBLE", "That person can't take over ownership of this workspace."],
  ])("explains %s in plain words", (code, message) => {
    expect(getBrandStaffErrorMessage(new ApiClientError("Server wording", code))).toBe(message);
  });

  it("still explains the shared brand refusals", () => {
    const error = new ApiClientError("Nope", "BRAND_PERMISSION_DENIED");

    expect(getBrandStaffErrorMessage(error)).toBe("Your role doesn't allow you to do this.");
  });

  it("falls back to the server message for any other API error", () => {
    const error = new ApiClientError("Role not found.", "ROLE_NOT_FOUND");

    expect(getBrandStaffErrorMessage(error)).toBe("Role not found.");
  });
});

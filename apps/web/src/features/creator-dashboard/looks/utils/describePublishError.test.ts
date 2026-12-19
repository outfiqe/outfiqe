import { describe, expect, it } from "vitest";

import { ApiClientError } from "@/shared/lib/apiClient";

import { describePublishError, PublishErrorCode } from "./describePublishError";

const publishError = (code: string, details?: unknown) =>
  new ApiClientError("backend message", code, details);

describe("describePublishError", () => {
  it("tells the member when posting reopens", () => {
    const message = describePublishError(
      publishError(PublishErrorCode.POSTING_RESTRICTED, {
        restrictedUntil: "2026-12-30T10:00:00.000Z",
      }),
    );

    expect(message).toBe("You can post again on 30 December 2026.");
  });

  it("falls back to a generic pause message without a usable date", () => {
    expect(describePublishError(publishError(PublishErrorCode.POSTING_RESTRICTED, undefined))).toBe(
      "Posting is paused on your account for now.",
    );
    expect(
      describePublishError(
        publishError(PublishErrorCode.POSTING_RESTRICTED, { restrictedUntil: "not-a-date" }),
      ),
    ).toBe("Posting is paused on your account for now.");
    expect(
      describePublishError(
        publishError(PublishErrorCode.POSTING_RESTRICTED, { restrictedUntil: 42 }),
      ),
    ).toBe("Posting is paused on your account for now.");
  });

  it.each([
    [PublishErrorCode.POSTING_QUOTA_REACHED, "You've reached today's posting limit"],
    [PublishErrorCode.EMAIL_NOT_VERIFIED, "Please verify your email address"],
    [PublishErrorCode.TAGGING_REQUIRES_MUSE, "Tagging products is available to muses only"],
    [PublishErrorCode.ACCOUNT_NOT_ACTIVE, "Your account can't post right now"],
    [PublishErrorCode.ONLY_SHOPPERS_CAN_POST, "Only shopper accounts can post looks"],
    [PublishErrorCode.AGREEMENT_REQUIRED, "accept the community guidelines"],
  ])("explains %s in plain words", (code, expectedFragment) => {
    expect(describePublishError(publishError(code))).toContain(expectedFragment);
  });

  it("uses the shared message for any other failure", () => {
    expect(describePublishError(publishError("SOMETHING_ELSE"))).toBe("backend message");
    expect(describePublishError(new Error("boom"))).toBe("Something went wrong. Please try again.");
  });
});

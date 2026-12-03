import { describe, expect, it } from "vitest";

import { ApiClientError } from "@/shared/lib/apiClient";

import { MUSE_APPLICATION_ERROR_CODE } from "../constants/museApplication.constants";
import {
  doesErrorMeanStatusChanged,
  doesErrorNeedFormFix,
  getMuseApplicationErrorMessage,
} from "./museApplicationErrors";

const buildApiError = (code: string, details?: unknown) =>
  new ApiClientError("Server words", code, details);

describe("getMuseApplicationErrorMessage", () => {
  it.each([
    MUSE_APPLICATION_ERROR_CODE.TERMS_OUTDATED,
    MUSE_APPLICATION_ERROR_CODE.ALREADY_A_MUSE,
    MUSE_APPLICATION_ERROR_CODE.ACTIVE_APPLICATION_EXISTS,
    MUSE_APPLICATION_ERROR_CODE.SOCIAL_PROFILE_ALREADY_SUBMITTED,
    MUSE_APPLICATION_ERROR_CODE.INVALID_SOCIAL_PROFILE,
    MUSE_APPLICATION_ERROR_CODE.PHOTO_UNUSABLE,
    MUSE_APPLICATION_ERROR_CODE.DUPLICATE_PHOTO,
    MUSE_APPLICATION_ERROR_CODE.STAFF_CANNOT_APPLY,
    MUSE_APPLICATION_ERROR_CODE.RATE_LIMITED,
  ])("has its own friendly words for %s", (code) => {
    const message = getMuseApplicationErrorMessage(buildApiError(code));

    expect(message).not.toBe("Server words");
    expect(message.length).toBeGreaterThan(0);
  });

  it("names the date a rejected applicant can apply again", () => {
    const message = getMuseApplicationErrorMessage(
      buildApiError(MUSE_APPLICATION_ERROR_CODE.REAPPLY_COOLDOWN, {
        reapplyAllowedAt: "2027-01-05T00:00:00.000Z",
      }),
    );

    expect(message).toBe("You can apply again from 5 January 2027.");
  });

  it("still reads well when the cooldown error has no date", () => {
    const message = getMuseApplicationErrorMessage(
      buildApiError(MUSE_APPLICATION_ERROR_CODE.REAPPLY_COOLDOWN),
    );

    expect(message).toMatch(/waiting period/);
  });

  it("falls back to the shared message mapping for other errors", () => {
    expect(getMuseApplicationErrorMessage(buildApiError("SOMETHING_ELSE"))).toBe("Server words");
    expect(getMuseApplicationErrorMessage(new Error("boom"))).toBe(
      "Something went wrong. Please try again.",
    );
  });
});

describe("error classification", () => {
  it("knows which errors mean the application's status changed under the user", () => {
    expect(
      doesErrorMeanStatusChanged(
        buildApiError(MUSE_APPLICATION_ERROR_CODE.ACTIVE_APPLICATION_EXISTS),
      ),
    ).toBe(true);
    expect(
      doesErrorMeanStatusChanged(buildApiError(MUSE_APPLICATION_ERROR_CODE.DUPLICATE_PHOTO)),
    ).toBe(false);
    expect(doesErrorMeanStatusChanged(new Error("boom"))).toBe(false);
  });

  it("knows which errors send the applicant back to fix the form", () => {
    expect(doesErrorNeedFormFix(buildApiError(MUSE_APPLICATION_ERROR_CODE.PHOTO_UNUSABLE))).toBe(
      true,
    );
    expect(doesErrorNeedFormFix(buildApiError(MUSE_APPLICATION_ERROR_CODE.RATE_LIMITED))).toBe(
      false,
    );
  });
});

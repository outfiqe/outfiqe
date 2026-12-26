import { MUSE_REOPEN_WINDOW_DAYS } from "@outfiqe/utils";
import { describe, expect, it } from "vitest";

import {
  getAvailableReviewActions,
  isReopenWindowOpen,
  isSecureUrl,
  toHistoryEventLabel,
  toPhotoCountLabel,
  toRelativeTime,
  toSocialLabel,
  toStatusFilter,
  toStyleInterestLabel,
} from "./museApplication.utils";

const NOW = new Date("2026-12-04T12:00:00.000Z");
const MS_PER_DAY = 86_400_000;

const daysAgo = (days: number): string => new Date(NOW.getTime() - days * MS_PER_DAY).toISOString();

describe("toStatusFilter", () => {
  it("sends no status for the active tab and the status otherwise", () => {
    expect(toStatusFilter("ACTIVE")).toBeUndefined();
    expect(toStatusFilter("APPROVED")).toBe("APPROVED");
  });
});

describe("getAvailableReviewActions", () => {
  it("offers every decision on a pending application", () => {
    expect(getAvailableReviewActions({ status: "PENDING_REVIEW", decidedAt: null }, NOW)).toEqual([
      "START_REVIEW",
      "APPROVE",
      "REJECT",
      "REQUEST_INFO",
    ]);
  });

  it("skips starting a review once it is under review", () => {
    expect(getAvailableReviewActions({ status: "UNDER_REVIEW", decidedAt: null }, NOW)).toEqual([
      "APPROVE",
      "REJECT",
      "REQUEST_INFO",
    ]);
  });

  it("only allows rejecting while waiting on the applicant", () => {
    expect(
      getAvailableReviewActions({ status: "MORE_INFO_REQUIRED", decidedAt: null }, NOW),
    ).toEqual(["REJECT"]);
  });

  it("offers nothing on approved or withdrawn applications", () => {
    expect(getAvailableReviewActions({ status: "APPROVED", decidedAt: daysAgo(1) }, NOW)).toEqual(
      [],
    );
    expect(getAvailableReviewActions({ status: "WITHDRAWN", decidedAt: null }, NOW)).toEqual([]);
  });

  it("offers reopen on a rejection only inside the reopen window", () => {
    const insideWindow = daysAgo(MUSE_REOPEN_WINDOW_DAYS - 1);
    const outsideWindow = daysAgo(MUSE_REOPEN_WINDOW_DAYS + 1);

    expect(getAvailableReviewActions({ status: "REJECTED", decidedAt: insideWindow }, NOW)).toEqual(
      ["REOPEN"],
    );
    expect(
      getAvailableReviewActions({ status: "REJECTED", decidedAt: outsideWindow }, NOW),
    ).toEqual([]);
  });
});

describe("isReopenWindowOpen", () => {
  it("is closed when nothing was decided", () => {
    expect(isReopenWindowOpen({ decidedAt: null }, NOW)).toBe(false);
  });
});

describe("toRelativeTime", () => {
  it("reads in minutes, hours and days", () => {
    expect(toRelativeTime("2026-12-04T11:59:40.000Z", NOW)).toBe("Just now");
    expect(toRelativeTime("2026-12-04T11:15:00.000Z", NOW)).toBe("45m ago");
    expect(toRelativeTime("2026-12-04T07:00:00.000Z", NOW)).toBe("5h ago");
    expect(toRelativeTime(daysAgo(3), NOW)).toBe("3d ago");
  });

  it("never reads as a negative time", () => {
    expect(toRelativeTime("2026-12-05T12:00:00.000Z", NOW)).toBe("Just now");
  });
});

describe("toSocialLabel", () => {
  it("names the platform and the handle", () => {
    expect(toSocialLabel({ socialPlatform: "INSTAGRAM", socialHandle: "sita.styles" })).toBe(
      "Instagram @sita.styles",
    );
    expect(toSocialLabel({ socialPlatform: "TIKTOK", socialHandle: "@sita" })).toBe("TikTok @sita");
  });

  it("is empty without a social profile", () => {
    expect(toSocialLabel({ socialPlatform: null, socialHandle: null })).toBeNull();
  });
});

describe("toPhotoCountLabel", () => {
  it("pluralises", () => {
    expect(toPhotoCountLabel(1)).toBe("1 photo");
    expect(toPhotoCountLabel(4)).toBe("4 photos");
  });
});

describe("isSecureUrl", () => {
  it("accepts https links only", () => {
    expect(isSecureUrl("https://www.instagram.com/sita/")).toBe(true);
    expect(isSecureUrl("http://example.com")).toBe(false);
    expect(isSecureUrl("javascript:alert(1)")).toBe(false);
    expect(isSecureUrl("not a url")).toBe(false);
  });
});

describe("toHistoryEventLabel", () => {
  it("shows the first submission and later moves", () => {
    expect(toHistoryEventLabel({ fromStatus: null, toStatus: "PENDING_REVIEW" })).toBe(
      "Pending review",
    );
    expect(toHistoryEventLabel({ fromStatus: "PENDING_REVIEW", toStatus: "UNDER_REVIEW" })).toBe(
      "Pending review → Under review",
    );
  });
});

describe("toStyleInterestLabel", () => {
  it("uses the shared label and falls back to the raw value", () => {
    expect(toStyleInterestLabel("ethnic-traditional")).toBe("Ethnic and traditional");
    expect(toStyleInterestLabel("unknown-style")).toBe("unknown-style");
  });
});

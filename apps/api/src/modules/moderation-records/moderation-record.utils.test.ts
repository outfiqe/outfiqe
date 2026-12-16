import { millisecondsInDay } from "date-fns/constants";
import { describe, expect, it } from "vitest";

import { ModerationDecision } from "#generated/prisma/enums.js";
import { CONTENT_REPORT_RESOLUTION_ACTION } from "#modules/content-reports/content-report.schemas.js";

import { computePurgeAfter, toModerationDecision } from "./moderation-record.utils.js";

describe("toModerationDecision", () => {
  it("maps removing content to REMOVE_CONTENT", () => {
    expect(toModerationDecision(CONTENT_REPORT_RESOLUTION_ACTION.REMOVE_CONTENT)).toBe(
      ModerationDecision.REMOVE_CONTENT,
    );
  });

  it("maps dismissing to DISMISS", () => {
    expect(toModerationDecision(CONTENT_REPORT_RESOLUTION_ACTION.DISMISS)).toBe(
      ModerationDecision.DISMISS,
    );
  });
});

describe("computePurgeAfter", () => {
  const decidedAt = new Date("2026-12-01T10:00:00.000Z");
  const retentionDays = 30;

  it("is null when no retention is configured", () => {
    expect(computePurgeAfter(decidedAt, undefined)).toBeNull();
  });

  it("adds the retention window to the decision time", () => {
    expect(computePurgeAfter(decidedAt, retentionDays)?.getTime()).toBe(
      decidedAt.getTime() + retentionDays * millisecondsInDay,
    );
  });
});

import { addDays } from "date-fns/addDays";
import { subDays } from "date-fns/subDays";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { countUpheldViolationsByAuthor, extendPostingRestriction } = vi.hoisted(() => ({
  countUpheldViolationsByAuthor: vi.fn<() => Promise<number>>(),
  extendPostingRestriction: vi.fn<() => Promise<void>>(),
}));

vi.mock("./moderation-record.repository.js", () => ({
  moderationRecordRepository: { countUpheldViolationsByAuthor, extendPostingRestriction },
}));
vi.mock("#modules/platform-audit/platform-audit.service.js", () => ({
  platformAudit: { record: vi.fn() },
}));

const { prisma: transaction } = await import("#db/prisma.js");
const { moderationRecordService } = await import("./moderation-record.service.js");
const {
  POSTING_RESTRICTION_DAYS,
  REPEAT_VIOLATION_WINDOW_DAYS,
  VIOLATIONS_BEFORE_POSTING_RESTRICTION,
} = await import("./moderation-record.constants.js");

const AUTHOR_ID = "author-1";
const NOW = new Date("2026-12-19T00:00:00.000Z");

beforeEach(() => {
  vi.clearAllMocks();
});

describe("restrictPostingForRepeatViolations", () => {
  it("does nothing below the violation threshold", async () => {
    countUpheldViolationsByAuthor.mockResolvedValue(VIOLATIONS_BEFORE_POSTING_RESTRICTION - 1);

    const wasRestricted = await moderationRecordService.restrictPostingForRepeatViolations(
      AUTHOR_ID,
      NOW,
      transaction,
    );

    expect(wasRestricted).toBe(false);
    expect(extendPostingRestriction).not.toHaveBeenCalled();
  });

  it("counts violations inside the window and restricts for the configured days at the threshold", async () => {
    countUpheldViolationsByAuthor.mockResolvedValue(VIOLATIONS_BEFORE_POSTING_RESTRICTION);

    const wasRestricted = await moderationRecordService.restrictPostingForRepeatViolations(
      AUTHOR_ID,
      NOW,
      transaction,
    );

    expect(wasRestricted).toBe(true);
    expect(countUpheldViolationsByAuthor).toHaveBeenCalledWith(
      AUTHOR_ID,
      subDays(NOW, REPEAT_VIOLATION_WINDOW_DAYS),
      transaction,
    );
    expect(extendPostingRestriction).toHaveBeenCalledWith(
      AUTHOR_ID,
      addDays(NOW, POSTING_RESTRICTION_DAYS),
      transaction,
    );
  });
});

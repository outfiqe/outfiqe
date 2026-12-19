import { randomUUID } from "node:crypto";

import { subDays } from "date-fns/subDays";
import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";

import { prisma } from "#db/prisma.js";
import {
  ContentReportReason,
  ContentReportSource,
  ContentReportStatus,
  ContentReportTarget,
  LookDiscoveryStatus,
  ModerationDecidedBy,
  ModerationDecision,
  UserRole,
} from "#generated/prisma/enums.js";
import { NEW_ACCOUNT_AGE_DAYS } from "#modules/creator-looks/creator-look.constants.js";
import {
  POSTING_RESTRICTION_DAYS,
  REPEAT_VIOLATION_WINDOW_DAYS,
  VIOLATIONS_BEFORE_POSTING_RESTRICTION,
} from "#modules/moderation-records/moderation-record.constants.js";
import { moderationRecordService } from "#modules/moderation-records/moderation-record.service.js";
import { redis } from "#redis/redis.client.js";
import { createAdminSession } from "#test/integration/auth-helpers.js";
import { REAL_BROWSER_UA } from "#test/integration/browser-user-agent.js";
import {
  authHeaderFor,
  createContentModerator,
  createLook,
  createPlainUser,
} from "#test/integration/creator-look-fixtures.js";
import { testApp } from "#test/integration/test-app.js";

import { REPORTS_BEFORE_REVIEW_HOLD } from "./content-report.constants.js";

const ESTABLISHED_ACCOUNT_AGE_DAYS = NEW_ACCOUNT_AGE_DAYS + 1;

const reportLookAs = (lookId: string, reporterIp: string, reporterUserId?: string) => {
  const reportRequest = request(testApp)
    .post("/api/content-reports")
    .set("User-Agent", REAL_BROWSER_UA)
    .set("X-Forwarded-For", reporterIp);
  const authorised = reporterUserId
    ? reportRequest.set("Authorization", authHeaderFor(reporterUserId))
    : reportRequest;
  return authorised.send({ targetType: "CREATOR_LOOK", targetId: lookId, reason: "NOT_FASHION" });
};

const reportLookFromDistinctReporters = async (lookId: string, reporterCount: number) => {
  for (let reporterIndex = 0; reporterIndex < reporterCount; reporterIndex += 1) {
    const reporter = await createPlainUser("Reporter", `reporter-${reporterIndex}`);
    const response = await reportLookAs(lookId, `10.0.0.${reporterIndex + 1}`, reporter.id);
    expect(response.status).toBe(202);
  }
};

const findLookStatus = async (lookId: string) =>
  (await prisma.creatorLook.findUniqueOrThrow({ where: { id: lookId } })).discoveryStatus;

const createEstablishedAuthor = async (handle: string) => {
  const author = await createPlainUser("Author", handle);
  await prisma.user.update({
    where: { id: author.id },
    data: { createdAt: subDays(new Date(), ESTABLISHED_ACCOUNT_AGE_DAYS) },
  });
  return author;
};

beforeEach(async () => {
  await redis.flushdb();
});

describe("report-threshold hold on looks", () => {
  it("keeps a look eligible below the threshold and holds it on the third distinct reporter", async () => {
    const author = await createEstablishedAuthor("threshold-author");
    const look = await createLook(author.id, "Reported look");

    await reportLookFromDistinctReporters(look.id, REPORTS_BEFORE_REVIEW_HOLD - 1);
    const statusBelowThreshold = await findLookStatus(look.id);
    const thirdReporter = await createPlainUser("Third Reporter", "third-reporter");
    await reportLookAs(look.id, "10.0.0.99", thirdReporter.id);

    expect(statusBelowThreshold).toBe(LookDiscoveryStatus.ELIGIBLE);
    expect(await findLookStatus(look.id)).toBe(LookDiscoveryStatus.HELD_REVIEW);
  });

  it("counts repeat reports from the same reporter once", async () => {
    const author = await createEstablishedAuthor("repeat-reporter-author");
    const look = await createLook(author.id, "Spam-reported look");
    const reporter = await createPlainUser("Repeater", "repeater");

    for (let attempt = 0; attempt < REPORTS_BEFORE_REVIEW_HOLD + 1; attempt += 1) {
      await reportLookAs(look.id, "10.0.1.1", reporter.id);
    }

    expect(await findLookStatus(look.id)).toBe(LookDiscoveryStatus.ELIGIBLE);
  });

  it("counts anonymous reporters by network identity", async () => {
    const author = await createEstablishedAuthor("anonymous-author");
    const look = await createLook(author.id, "Anonymously reported");

    for (let reporterIndex = 0; reporterIndex < REPORTS_BEFORE_REVIEW_HOLD; reporterIndex += 1) {
      await reportLookAs(look.id, `10.0.2.${reporterIndex + 1}`);
    }

    expect(await findLookStatus(look.id)).toBe(LookDiscoveryStatus.HELD_REVIEW);
  });

  it("holds a look that was still waiting out the new-account window", async () => {
    const author = await createPlainUser("Fresh Author", "fresh-author");
    const look = await createLook(author.id, "Fresh look", LookDiscoveryStatus.HELD_NEW_ACCOUNT);

    await reportLookFromDistinctReporters(look.id, REPORTS_BEFORE_REVIEW_HOLD);

    expect(await findLookStatus(look.id)).toBe(LookDiscoveryStatus.HELD_REVIEW);
  });

  it("never overrides a suppressed look", async () => {
    const author = await createEstablishedAuthor("suppressed-author");
    const look = await createLook(author.id, "Suppressed look", LookDiscoveryStatus.SUPPRESSED);

    await reportLookFromDistinctReporters(look.id, REPORTS_BEFORE_REVIEW_HOLD);

    expect(await findLookStatus(look.id)).toBe(LookDiscoveryStatus.SUPPRESSED);
  });

  it("holds the look exactly once when the threshold reports arrive concurrently", async () => {
    const author = await createEstablishedAuthor("concurrent-author");
    const look = await createLook(author.id, "Concurrently reported");

    await Promise.all(
      Array.from({ length: REPORTS_BEFORE_REVIEW_HOLD }, (_, reporterIndex) =>
        reportLookAs(look.id, `10.0.3.${reporterIndex + 1}`),
      ),
    );

    expect(await findLookStatus(look.id)).toBe(LookDiscoveryStatus.HELD_REVIEW);
  });
});

describe("resolving reports on a held look", () => {
  const holdLookWithReports = async (lookId: string) => {
    await reportLookFromDistinctReporters(lookId, REPORTS_BEFORE_REVIEW_HOLD);
    expect(await findLookStatus(lookId)).toBe(LookDiscoveryStatus.HELD_REVIEW);
  };

  const dismissReport = async (authHeader: string, reportId: string) =>
    request(testApp)
      .post(`/api/content-reports/${reportId}/resolve`)
      .set("Authorization", authHeader)
      .send({ action: "DISMISS" });

  it("keeps the look held until open reports fall below the threshold, then restores it", async () => {
    const { authHeader } = await createAdminSession();
    const author = await createEstablishedAuthor("restore-author");
    const look = await createLook(author.id, "Held then restored");
    await holdLookWithReports(look.id);
    const [firstReport, secondReport] = await prisma.contentReport.findMany({
      where: { targetId: look.id },
      orderBy: { createdAt: "asc" },
    });

    await dismissReport(authHeader, firstReport?.id ?? "");
    const statusAfterFirstDismissal = await findLookStatus(look.id);
    await dismissReport(authHeader, secondReport?.id ?? "");

    expect(statusAfterFirstDismissal).toBe(LookDiscoveryStatus.ELIGIBLE);
    expect(await findLookStatus(look.id)).toBe(LookDiscoveryStatus.ELIGIBLE);
  });

  it("restores a duplicate-held look to eligible when staff dismiss the system report", async () => {
    const { authHeader } = await createAdminSession();
    const author = await createEstablishedAuthor("duplicate-restore-author");
    const look = await createLook(author.id, "Duplicate held", LookDiscoveryStatus.HELD_REVIEW);
    const systemReport = await prisma.contentReport.create({
      data: {
        targetType: "CREATOR_LOOK",
        targetId: look.id,
        reason: "INTELLECTUAL_PROPERTY",
        source: ContentReportSource.SYSTEM_DUPLICATE_IMAGE,
      },
    });

    const response = await dismissReport(authHeader, systemReport.id);

    expect(response.status).toBe(200);
    expect(await findLookStatus(look.id)).toBe(LookDiscoveryStatus.ELIGIBLE);
  });

  it("returns a restored look of a still-new account to the new-account hold", async () => {
    const { authHeader } = await createAdminSession();
    const author = await createPlainUser("Brand New Author", "brand-new-author");
    const look = await createLook(author.id, "New author held", LookDiscoveryStatus.HELD_REVIEW);
    const systemReport = await prisma.contentReport.create({
      data: {
        targetType: "CREATOR_LOOK",
        targetId: look.id,
        reason: "INTELLECTUAL_PROPERTY",
        source: ContentReportSource.SYSTEM_DUPLICATE_IMAGE,
      },
    });

    await dismissReport(authHeader, systemReport.id);

    expect(await findLookStatus(look.id)).toBe(LookDiscoveryStatus.HELD_NEW_ACCOUNT);
  });

  it("never lifts a suppressed look when a report on it is dismissed", async () => {
    const { authHeader } = await createAdminSession();
    const author = await createEstablishedAuthor("still-suppressed-author");
    const look = await createLook(author.id, "Suppressed", LookDiscoveryStatus.SUPPRESSED);
    const report = await prisma.contentReport.create({
      data: { targetType: "CREATOR_LOOK", targetId: look.id, reason: "SPAM" },
    });

    await dismissReport(authHeader, report.id);

    expect(await findLookStatus(look.id)).toBe(LookDiscoveryStatus.SUPPRESSED);
  });
});

describe("report list exposes the report source and the look's discovery status", () => {
  it("shows both on a system-generated report", async () => {
    const { authHeader } = await createAdminSession();
    const author = await createEstablishedAuthor("listed-author");
    const look = await createLook(author.id, "Listed look", LookDiscoveryStatus.HELD_REVIEW);
    await prisma.contentReport.create({
      data: {
        targetType: "CREATOR_LOOK",
        targetId: look.id,
        reason: "INTELLECTUAL_PROPERTY",
        source: ContentReportSource.SYSTEM_DUPLICATE_IMAGE,
      },
    });

    const response = await request(testApp)
      .get("/api/content-reports")
      .set("Authorization", authHeader);

    expect(response.status).toBe(200);
    expect(response.body.data.items[0]).toMatchObject({
      source: ContentReportSource.SYSTEM_DUPLICATE_IMAGE,
      target: { discoveryStatus: LookDiscoveryStatus.HELD_REVIEW },
    });
  });
});

describe("repeat offenders", () => {
  const removeLooksUpheld = async (
    moderatorAuthHeader: string,
    authorId: string,
    count: number,
  ) => {
    for (let removalIndex = 0; removalIndex < count; removalIndex += 1) {
      const look = await createLook(authorId, `Violating look ${randomUUID()}`);
      const report = await prisma.contentReport.create({
        data: { targetType: "CREATOR_LOOK", targetId: look.id, reason: "SPAM" },
      });
      const response = await request(testApp)
        .post(`/api/content-reports/${report.id}/resolve`)
        .set("Authorization", moderatorAuthHeader)
        .send({ action: "REMOVE_CONTENT" });
      expect(response.status).toBe(200);
    }
  };

  const recordUpheldViolationDecidedAt = async (authorId: string, decidedAt: Date) => {
    const look = await createLook(authorId, `Old violating look ${randomUUID()}`);
    const report = await prisma.contentReport.create({
      data: {
        targetType: ContentReportTarget.CREATOR_LOOK,
        targetId: look.id,
        reason: ContentReportReason.SPAM,
        status: ContentReportStatus.ACTIONED,
      },
    });
    await prisma.moderationRecord.create({
      data: {
        reportId: report.id,
        targetType: ContentReportTarget.CREATOR_LOOK,
        targetId: look.id,
        reportReason: ContentReportReason.SPAM,
        reportedAt: decidedAt,
        decision: ModerationDecision.REMOVE_CONTENT,
        decidedAt,
        decidedBy: ModerationDecidedBy.MODERATOR,
      },
    });
  };

  it("restricts posting for 14 days once the third violation in 90 days is upheld, and blocks publishing", async () => {
    const moderator = await createContentModerator("Moderator", "restrict-moderator");
    const moderatorAuth = authHeaderFor(moderator.id, UserRole.ADMIN);
    const author = await createEstablishedAuthor("repeat-offender");

    await removeLooksUpheld(moderatorAuth, author.id, VIOLATIONS_BEFORE_POSTING_RESTRICTION - 1);
    const beforeThirdViolation = await prisma.user.findUniqueOrThrow({ where: { id: author.id } });
    await removeLooksUpheld(moderatorAuth, author.id, 1);

    expect(beforeThirdViolation.postingRestrictedUntil).toBeNull();
    const restricted = await prisma.user.findUniqueOrThrow({ where: { id: author.id } });
    const restrictionMs = (restricted.postingRestrictedUntil?.getTime() ?? 0) - Date.now();
    const expectedRestrictionMs = POSTING_RESTRICTION_DAYS * 24 * 60 * 60 * 1000;
    expect(restrictionMs).toBeGreaterThan(expectedRestrictionMs - 60_000);
    expect(restrictionMs).toBeLessThanOrEqual(expectedRestrictionMs);

    const blockedPost = await request(testApp)
      .post("/api/creator-looks")
      .set("Authorization", authHeaderFor(author.id))
      .send({
        category: "OUTFIT",
        imageUrls: ["https://cdn.outfiqe.test/x.jpg"],
        taggedProducts: [],
      });
    expect(blockedPost.status).toBe(403);
    expect(blockedPost.body.code).toBe("POSTING_RESTRICTED");
  });

  it("ignores violations older than the 90-day window and dismissed reports", async () => {
    const moderator = await createContentModerator("Window Moderator", "window-moderator");
    const moderatorAuth = authHeaderFor(moderator.id, UserRole.ADMIN);
    const author = await createEstablishedAuthor("old-offender");
    const outsideWindow = subDays(new Date(), REPEAT_VIOLATION_WINDOW_DAYS + 1);
    for (
      let violationIndex = 1;
      violationIndex < VIOLATIONS_BEFORE_POSTING_RESTRICTION;
      violationIndex += 1
    ) {
      await recordUpheldViolationDecidedAt(author.id, outsideWindow);
    }

    await removeLooksUpheld(moderatorAuth, author.id, 1);

    const stored = await prisma.user.findUniqueOrThrow({ where: { id: author.id } });
    expect(stored.postingRestrictedUntil).toBeNull();
  });

  it("recomputes from records, so repeating the check does not stack or shorten the restriction", async () => {
    const moderator = await createContentModerator("Idem Moderator", "idem-moderator");
    const moderatorAuth = authHeaderFor(moderator.id, UserRole.ADMIN);
    const author = await createEstablishedAuthor("idempotent-offender");
    await removeLooksUpheld(moderatorAuth, author.id, VIOLATIONS_BEFORE_POSTING_RESTRICTION);
    const farFuture = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000);
    await prisma.user.update({
      where: { id: author.id },
      data: { postingRestrictedUntil: farFuture },
    });

    await prisma.$transaction((tx) =>
      moderationRecordService.restrictPostingForRepeatViolations(author.id, new Date(), tx),
    );

    const stored = await prisma.user.findUniqueOrThrow({ where: { id: author.id } });
    expect(stored.postingRestrictedUntil?.getTime()).toBe(farFuture.getTime());
  });
});

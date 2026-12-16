import { randomUUID } from "node:crypto";

import { millisecondsInDay } from "date-fns/constants";
import request from "supertest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { env } from "#config/env.config.js";
import { HTTP_STATUS } from "#constants/http.constants.js";
import { prisma } from "#db/prisma.js";
import {
  ContentReportReason,
  ContentReportTarget,
  CreatorStatus,
} from "#generated/prisma/enums.js";
import { moderationRecordRepository } from "#modules/moderation-records/moderation-record.repository.js";
import { PLATFORM_AUDIT_ACTION } from "#modules/platform-audit/platform-audit.constants.js";
import { redis } from "#redis/redis.client.js";
import { createRoleLimitedStaffSession } from "#test/integration/auth-helpers.js";
import { UNRELATED_PLATFORM_PERMISSION_KEY } from "#test/integration/crm-fixtures.js";
import { testApp } from "#test/integration/test-app.js";
import { uniquePhone } from "#test/integration/unique-values.js";

import { MODERATION_RECORD_AUDIT_TARGET_TYPE } from "./moderation-record.constants.js";

const MODERATE_KEY = "platform:content:moderate";
const READ_KEY = "platform:moderation-records:read";
const RETENTION_DAYS = 30;
const SMALL_PAGE_SIZE = 2;
const OVER_MAX_PAGE_SIZE = 101;
const UNKNOWN_RECORD_ID = "00000000-0000-4000-8000-000000000009";

beforeEach(async () => {
  await redis.flushdb();
});

afterEach(() => {
  vi.restoreAllMocks();
  env.MODERATION_RECORD_RETENTION_DAYS = undefined;
});

const createUser = (name = "Someone") =>
  prisma.user.create({
    data: {
      email: `${randomUUID()}@moderation.outfiqe.test`,
      name,
      handle: `mr-${randomUUID().slice(0, 8)}`,
      phone: uniquePhone(),
      passwordHash: "not-used-in-tests",
      isCreator: true,
      creatorStatus: CreatorStatus.APPROVED,
    },
  });

const createLookReport = async (reportedById: string | null = null) => {
  const author = await createUser("Author");
  const look = await prisma.creatorLook.create({
    data: {
      creatorId: author.id,
      imageUrl: `https://cdn.outfiqe.test/${randomUUID()}.jpg`,
      caption: "Reported look",
    },
  });
  const report = await prisma.contentReport.create({
    data: {
      targetType: ContentReportTarget.CREATOR_LOOK,
      targetId: look.id,
      reason: ContentReportReason.SPAM,
      note: "Looks like spam",
      reportedById,
    },
  });
  return { author, look, report };
};

const resolve = (
  authHeader: string,
  reportId: string,
  body: { action: "DISMISS" | "REMOVE_CONTENT"; note?: string },
) =>
  request(testApp)
    .post(`/api/content-reports/${reportId}/resolve`)
    .set("Authorization", authHeader)
    .send(body);

const insertRecordWithPurgeDate = async (purgeAfter: Date | null): Promise<string> => {
  const recordId = randomUUID();
  await prisma.$executeRaw`
    INSERT INTO moderation_records (
      id, report_id, target_type, target_id, report_reason, reported_at,
      decision, decided_at, decided_by, purge_after
    ) VALUES (
      ${recordId}::uuid, ${randomUUID()}::uuid, 'CREATOR_LOOK', ${randomUUID()}::uuid, 'SPAM', now(),
      'DISMISS', now(), 'UNKNOWN', ${purgeAfter}
    )
  `;
  return recordId;
};

describe("resolving a report writes a moderation record", () => {
  it("records a dismissal and one audit entry", async () => {
    const moderator = await createRoleLimitedStaffSession(MODERATE_KEY);
    const reporter = await createUser("Reporter");
    const { look, report } = await createLookReport(reporter.id);

    const response = await resolve(moderator.authHeader, report.id, {
      action: "DISMISS",
      note: "Looks fine.",
    });

    expect(response.status).toBe(200);
    const records = await prisma.moderationRecord.findMany();
    expect(records).toHaveLength(1);
    expect(records[0]).toMatchObject({
      reportId: report.id,
      targetType: ContentReportTarget.CREATOR_LOOK,
      targetId: look.id,
      reportReason: ContentReportReason.SPAM,
      reportNote: "Looks like spam",
      reportedAt: report.createdAt,
      decision: "DISMISS",
      decisionNote: "Looks fine.",
      decidedBy: "MODERATOR",
      decidedById: moderator.userId,
      targetExisted: true,
      isBackfilled: false,
      purgeAfter: null,
    });
    const storedReport = await prisma.contentReport.findUniqueOrThrow({ where: { id: report.id } });
    expect(records[0]?.decidedAt).toEqual(storedReport.resolvedAt);

    const auditEntries = await prisma.platformAuditLog.findMany({
      where: { action: PLATFORM_AUDIT_ACTION.CONTENT_REPORT_RESOLVED },
    });
    expect(auditEntries).toHaveLength(1);
    expect(auditEntries[0]).toMatchObject({ actorUserId: moderator.userId, targetId: report.id });
  });

  it("records a removal and one audit entry", async () => {
    const moderator = await createRoleLimitedStaffSession(MODERATE_KEY);
    const { look, report } = await createLookReport();

    const response = await resolve(moderator.authHeader, report.id, { action: "REMOVE_CONTENT" });

    expect(response.status).toBe(200);
    expect(response.body.data).toEqual({ contentRemoved: true });
    const records = await prisma.moderationRecord.findMany();
    expect(records).toHaveLength(1);
    expect(records[0]).toMatchObject({
      reportId: report.id,
      targetId: look.id,
      decision: "REMOVE_CONTENT",
      decisionNote: null,
      targetExisted: true,
    });
    const auditEntries = await prisma.platformAuditLog.findMany({
      where: { action: PLATFORM_AUDIT_ACTION.CONTENT_REPORT_RESOLVED },
    });
    expect(auditEntries).toHaveLength(1);
  });

  it("records that the target no longer existed when it was already gone", async () => {
    const moderator = await createRoleLimitedStaffSession(MODERATE_KEY);
    const { look, report } = await createLookReport();
    await prisma.creatorLook.update({ where: { id: look.id }, data: { deletedAt: new Date() } });

    await resolve(moderator.authHeader, report.id, { action: "REMOVE_CONTENT" });

    const record = await prisma.moderationRecord.findFirstOrThrow();
    expect(record.targetExisted).toBe(false);
  });

  it("lets exactly one of two concurrent resolves win", async () => {
    const moderator = await createRoleLimitedStaffSession(MODERATE_KEY);
    const { report } = await createLookReport();

    const responses = await Promise.all([
      resolve(moderator.authHeader, report.id, { action: "DISMISS" }),
      resolve(moderator.authHeader, report.id, { action: "DISMISS" }),
    ]);

    expect(responses.map(({ status }) => status).sort()).toEqual([200, 409]);
    expect(await prisma.moderationRecord.count()).toBe(1);
  });

  it("leaves the report open and writes no record when the record insert fails", async () => {
    const moderator = await createRoleLimitedStaffSession(MODERATE_KEY);
    const { report } = await createLookReport();
    vi.spyOn(moderationRecordRepository, "create").mockRejectedValueOnce(
      new Error("insert failed"),
    );

    const response = await resolve(moderator.authHeader, report.id, { action: "DISMISS" });

    expect(response.status).toBe(500);
    const storedReport = await prisma.contentReport.findUniqueOrThrow({ where: { id: report.id } });
    expect(storedReport).toMatchObject({ status: "OPEN", resolvedAt: null, resolvedById: null });
    expect(await prisma.moderationRecord.count()).toBe(0);
  });

  it("stamps purgeAfter from the configured retention window", async () => {
    env.MODERATION_RECORD_RETENTION_DAYS = RETENTION_DAYS;
    const moderator = await createRoleLimitedStaffSession(MODERATE_KEY);
    const { report } = await createLookReport();

    await resolve(moderator.authHeader, report.id, { action: "DISMISS" });

    const record = await prisma.moderationRecord.findFirstOrThrow();
    expect(record.purgeAfter?.getTime()).toBe(
      record.decidedAt.getTime() + RETENTION_DAYS * millisecondsInDay,
    );
  });
});

describe("moderation record immutability", () => {
  it("rejects updates", async () => {
    const recordId = await insertRecordWithPurgeDate(null);

    await expect(
      prisma.$executeRaw`UPDATE moderation_records SET decision_note = 'edited' WHERE id = ${recordId}::uuid`,
    ).rejects.toThrow();
  });

  it("rejects deleting a record that has no purge date", async () => {
    const recordId = await insertRecordWithPurgeDate(null);

    await expect(
      prisma.$executeRaw`DELETE FROM moderation_records WHERE id = ${recordId}::uuid`,
    ).rejects.toThrow();
    expect(await prisma.moderationRecord.count()).toBe(1);
  });

  it("rejects deleting a record whose purge date is still in the future", async () => {
    const recordId = await insertRecordWithPurgeDate(new Date(Date.now() + millisecondsInDay));

    await expect(
      prisma.$executeRaw`DELETE FROM moderation_records WHERE id = ${recordId}::uuid`,
    ).rejects.toThrow();
  });

  it("allows deleting a record once its purge date has passed", async () => {
    const recordId = await insertRecordWithPurgeDate(new Date(Date.now() - millisecondsInDay));

    await prisma.$executeRaw`DELETE FROM moderation_records WHERE id = ${recordId}::uuid`;

    expect(await prisma.moderationRecord.count()).toBe(0);
  });

  it("survives deleting the content, report, reporter and moderator", async () => {
    const moderator = await createRoleLimitedStaffSession(MODERATE_KEY);
    const viewer = await createRoleLimitedStaffSession(READ_KEY);
    const reporter = await createUser("Reporter");
    const { look, report } = await createLookReport(reporter.id);
    await resolve(moderator.authHeader, report.id, { action: "DISMISS" });
    const before = await prisma.moderationRecord.findFirstOrThrow();

    await prisma.creatorLook.delete({ where: { id: look.id } });
    await prisma.contentReport.delete({ where: { id: report.id } });
    await prisma.user.delete({ where: { id: reporter.id } });
    await prisma.user.delete({ where: { id: moderator.userId } });

    const after = await prisma.moderationRecord.findFirstOrThrow();
    expect(after).toEqual(before);
    const response = await request(testApp)
      .get(`/api/platform/moderation-records/${before.id}`)
      .set("Authorization", viewer.authHeader);
    expect(response.status).toBe(200);
    expect(response.body.data).toMatchObject({
      id: before.id,
      decidedById: moderator.userId,
      decidedByName: null,
    });
  });
});

describe("GET /api/platform/moderation-records", () => {
  const seedResolvedReports = async (count: number) => {
    const moderator = await createRoleLimitedStaffSession(MODERATE_KEY);
    for (let index = 0; index < count; index += 1) {
      const { report } = await createLookReport();
      await resolve(moderator.authHeader, report.id, {
        action: index % 2 === 0 ? "DISMISS" : "REMOVE_CONTENT",
      });
    }
    return moderator;
  };

  it("403s staff without the read permission", async () => {
    const { authHeader } = await createRoleLimitedStaffSession(UNRELATED_PLATFORM_PERMISSION_KEY);

    const response = await request(testApp)
      .get("/api/platform/moderation-records")
      .set("Authorization", authHeader);

    expect(response.status).toBe(403);
  });

  it("returns an empty page when nothing has been resolved", async () => {
    const { authHeader } = await createRoleLimitedStaffSession(READ_KEY);

    const response = await request(testApp)
      .get("/api/platform/moderation-records")
      .set("Authorization", authHeader);

    expect(response.status).toBe(200);
    expect(response.body.data).toEqual({ items: [], nextCursor: null });
  });

  it("lists newest first, names the moderator and pages through every record once", async () => {
    const moderator = await seedResolvedReports(3);
    const { authHeader } = await createRoleLimitedStaffSession(READ_KEY);

    const firstPage = await request(testApp)
      .get(`/api/platform/moderation-records?limit=${SMALL_PAGE_SIZE}`)
      .set("Authorization", authHeader);
    const secondPage = await request(testApp)
      .get(
        `/api/platform/moderation-records?limit=${SMALL_PAGE_SIZE}&cursor=${firstPage.body.data.nextCursor}`,
      )
      .set("Authorization", authHeader);

    expect(firstPage.body.data.items).toHaveLength(SMALL_PAGE_SIZE);
    expect(firstPage.body.data.nextCursor).not.toBeNull();
    expect(secondPage.body.data.items).toHaveLength(1);
    expect(secondPage.body.data.nextCursor).toBeNull();
    const listedIds = [...firstPage.body.data.items, ...secondPage.body.data.items].map(
      ({ id }: { id: string }) => id,
    );
    expect(new Set(listedIds).size).toBe(3);
    const decidedTimes = [...firstPage.body.data.items, ...secondPage.body.data.items].map(
      ({ decidedAt }: { decidedAt: string }) => Date.parse(decidedAt),
    );
    expect(decidedTimes).toEqual([...decidedTimes].sort((left, right) => right - left));
    expect(firstPage.body.data.items[0].decidedById).toBe(moderator.userId);
    expect(typeof firstPage.body.data.items[0].decidedByName).toBe("string");
  });

  it("filters by decision, target and decided-at range", async () => {
    await seedResolvedReports(3);
    const { authHeader } = await createRoleLimitedStaffSession(READ_KEY);
    const fetchRecords = (query: string) =>
      request(testApp)
        .get(`/api/platform/moderation-records?${query}`)
        .set("Authorization", authHeader);

    const dismissals = await fetchRecords("decision=DISMISS");
    const removals = await fetchRecords("decision=REMOVE_CONTENT");
    const byTarget = await fetchRecords(
      `targetType=CREATOR_LOOK&targetId=${dismissals.body.data.items[0].targetId}`,
    );
    const futureOnly = await fetchRecords(
      `from=${new Date(Date.now() + millisecondsInDay).toISOString()}`,
    );
    const pastOnly = await fetchRecords(
      `to=${new Date(Date.now() - millisecondsInDay).toISOString()}`,
    );
    const sinceYesterday = await fetchRecords(
      `from=${new Date(Date.now() - millisecondsInDay).toISOString()}`,
    );

    expect(dismissals.body.data.items).toHaveLength(2);
    expect(removals.body.data.items).toHaveLength(1);
    expect(byTarget.body.data.items).toHaveLength(1);
    expect(futureOnly.body.data.items).toHaveLength(0);
    expect(pastOnly.body.data.items).toHaveLength(0);
    expect(sinceYesterday.body.data.items).toHaveLength(3);
  });

  it("rejects out-of-range limits and malformed filters", async () => {
    const { authHeader } = await createRoleLimitedStaffSession(READ_KEY);
    const fetchStatus = async (query: string) =>
      (
        await request(testApp)
          .get(`/api/platform/moderation-records?${query}`)
          .set("Authorization", authHeader)
      ).status;

    expect(await fetchStatus("limit=0")).toBe(HTTP_STATUS.UNPROCESSABLE_ENTITY);
    expect(await fetchStatus(`limit=${OVER_MAX_PAGE_SIZE}`)).toBe(HTTP_STATUS.UNPROCESSABLE_ENTITY);
    expect(await fetchStatus("decision=MAYBE")).toBe(HTTP_STATUS.UNPROCESSABLE_ENTITY);
    expect(await fetchStatus("targetId=not-a-uuid")).toBe(HTTP_STATUS.UNPROCESSABLE_ENTITY);
  });

  it("writes one audit entry per list request without record contents", async () => {
    await seedResolvedReports(2);
    const viewer = await createRoleLimitedStaffSession(READ_KEY);

    await request(testApp)
      .get("/api/platform/moderation-records?decision=DISMISS")
      .set("Authorization", viewer.authHeader);

    const auditEntries = await prisma.platformAuditLog.findMany({
      where: { action: PLATFORM_AUDIT_ACTION.MODERATION_RECORD_VIEWED },
    });
    expect(auditEntries).toHaveLength(1);
    expect(auditEntries[0]).toMatchObject({
      actorUserId: viewer.userId,
      targetType: MODERATION_RECORD_AUDIT_TARGET_TYPE,
      targetId: null,
    });
    expect(auditEntries[0]?.metadata).toMatchObject({ appliedFilters: { decision: "DISMISS" } });
  });
});

describe("GET /api/platform/moderation-records/:recordId", () => {
  it("returns the record and writes an audit entry", async () => {
    const moderator = await createRoleLimitedStaffSession(MODERATE_KEY);
    const viewer = await createRoleLimitedStaffSession(READ_KEY);
    const { report } = await createLookReport();
    await resolve(moderator.authHeader, report.id, { action: "DISMISS" });
    const record = await prisma.moderationRecord.findFirstOrThrow();

    const response = await request(testApp)
      .get(`/api/platform/moderation-records/${record.id}`)
      .set("Authorization", viewer.authHeader);

    expect(response.status).toBe(200);
    expect(response.body.data).toMatchObject({
      id: record.id,
      reportId: report.id,
      decision: "DISMISS",
      decidedByName: expect.any(String),
    });
    const auditEntries = await prisma.platformAuditLog.findMany({
      where: { action: PLATFORM_AUDIT_ACTION.MODERATION_RECORD_VIEWED },
    });
    expect(auditEntries).toHaveLength(1);
    expect(auditEntries[0]).toMatchObject({ actorUserId: viewer.userId, targetId: record.id });
  });

  it("404s an unknown record without writing an audit entry", async () => {
    const { authHeader } = await createRoleLimitedStaffSession(READ_KEY);

    const response = await request(testApp)
      .get(`/api/platform/moderation-records/${UNKNOWN_RECORD_ID}`)
      .set("Authorization", authHeader);

    expect(response.status).toBe(404);
    expect(
      await prisma.platformAuditLog.count({
        where: { action: PLATFORM_AUDIT_ACTION.MODERATION_RECORD_VIEWED },
      }),
    ).toBe(0);
  });

  it("403s staff without the read permission", async () => {
    const { authHeader } = await createRoleLimitedStaffSession(UNRELATED_PLATFORM_PERMISSION_KEY);

    const response = await request(testApp)
      .get(`/api/platform/moderation-records/${UNKNOWN_RECORD_ID}`)
      .set("Authorization", authHeader);

    expect(response.status).toBe(403);
  });
});

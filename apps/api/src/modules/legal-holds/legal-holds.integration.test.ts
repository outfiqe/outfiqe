import { randomUUID } from "node:crypto";

import { addDays } from "date-fns/addDays";
import { subDays } from "date-fns/subDays";
import request from "supertest";
import { describe, expect, it, vi } from "vitest";

import { HTTP_STATUS } from "#constants/http.constants.js";
import { prisma } from "#db/prisma.js";
import {
  AccountErasureStatus,
  AccountStatus,
  LegalHoldReason,
  LegalHoldStatus,
  LegalHoldTarget,
} from "#generated/prisma/enums.js";
import { accountErasureRepository } from "#modules/account-privacy/account-erasure.repository.js";
import { accountErasureWorker } from "#modules/account-privacy/account-erasure.worker.js";
import { PLATFORM_AUDIT_ACTION } from "#modules/platform-audit/platform-audit.constants.js";
import {
  createAdminSessionWithPlatformPermissions,
  createRoleLimitedStaffSession,
} from "#test/integration/auth-helpers.js";
import { createLook } from "#test/integration/creator-look-fixtures.js";
import { createClosedAccountPastReopenWindow } from "#test/integration/erasure-fixtures.js";
import { testApp } from "#test/integration/test-app.js";

vi.mock("#lib/email.utils.js", () => ({ sendEmail: vi.fn().mockResolvedValue(true) }));

const HOLD_NOTE = "Copyright complaint from the rights holder";
const REVIEW_IN_DAYS = 90;
const ONE_DAY = 1;

const openHold = (
  authHeader: string,
  targetId: string,
  reviewDueAt = addDays(new Date(), REVIEW_IN_DAYS),
  targetType: LegalHoldTarget = LegalHoldTarget.CREATOR_LOOK,
) =>
  request(testApp).post("/api/platform/legal-holds").set("Authorization", authHeader).send({
    targetType,
    targetId,
    reason: LegalHoldReason.COPYRIGHT_COMPLAINT,
    note: HOLD_NOTE,
    reviewDueAt: reviewDueAt.toISOString(),
  });

const createHoldManager = () =>
  createAdminSessionWithPlatformPermissions("platform:legal-holds:manage");

const createHoldablePost = async () => {
  const closed = await createClosedAccountPastReopenWindow();
  const look = await createLook(closed.userId, "Held look");
  return { closed, look };
};

describe("opening a legal hold", () => {
  it("is refused without the legal hold permission", async () => {
    const { look } = await createHoldablePost();
    const staff = await createRoleLimitedStaffSession("platform:compliance:manage");

    const response = await openHold(staff.authHeader, look.id);

    expect(response.status).toBe(HTTP_STATUS.FORBIDDEN);
  });

  it("holds the named post and records who opened it", async () => {
    const { look } = await createHoldablePost();
    const manager = await createHoldManager();

    const response = await openHold(manager.authHeader, look.id);

    expect(response.status).toBe(HTTP_STATUS.CREATED);
    expect(response.body.data).toMatchObject({
      targetId: look.id,
      status: LegalHoldStatus.ACTIVE,
      createdById: manager.userId,
    });
    const entries = await prisma.platformAuditLog.findMany({
      where: { action: PLATFORM_AUDIT_ACTION.LEGAL_HOLD_OPENED, targetId: response.body.data.id },
    });
    expect(entries).toHaveLength(1);
  });

  it("refuses a second active hold on the same post", async () => {
    const { look } = await createHoldablePost();
    const manager = await createHoldManager();
    await openHold(manager.authHeader, look.id);

    const response = await openHold(manager.authHeader, look.id);

    expect(response.status).toBe(HTTP_STATUS.CONFLICT);
  });

  it("refuses content that no longer exists", async () => {
    const manager = await createHoldManager();

    const response = await openHold(manager.authHeader, randomUUID());

    expect(response.status).toBe(HTTP_STATUS.NOT_FOUND);
  });

  it("refuses a review date in the past", async () => {
    const { look } = await createHoldablePost();
    const manager = await createHoldManager();

    const response = await openHold(manager.authHeader, look.id, subDays(new Date(), ONE_DAY));

    expect(response.status).toBe(HTTP_STATUS.BAD_REQUEST);
  });
});

describe("viewing and changing a legal hold", () => {
  it("logs every view of the list and of a single hold", async () => {
    const { look } = await createHoldablePost();
    const manager = await createHoldManager();
    const opened = await openHold(manager.authHeader, look.id);
    const holdId = opened.body.data.id;

    const list = await request(testApp)
      .get("/api/platform/legal-holds")
      .query({ status: LegalHoldStatus.ACTIVE })
      .set("Authorization", manager.authHeader);
    const single = await request(testApp)
      .get(`/api/platform/legal-holds/${holdId}`)
      .set("Authorization", manager.authHeader);

    expect(list.status).toBe(HTTP_STATUS.OK);
    expect(list.body.data.items.map(({ id }: { id: string }) => id)).toContain(holdId);
    expect(single.status).toBe(HTTP_STATUS.OK);
    const views = await prisma.platformAuditLog.count({
      where: { action: PLATFORM_AUDIT_ACTION.LEGAL_HOLD_VIEWED, actorUserId: manager.userId },
    });
    expect(views).toBe(2);
  });

  it("changes the review date and logs it", async () => {
    const { look } = await createHoldablePost();
    const manager = await createHoldManager();
    const holdId = (await openHold(manager.authHeader, look.id)).body.data.id;
    const later = addDays(new Date(), REVIEW_IN_DAYS * 2);

    const response = await request(testApp)
      .patch(`/api/platform/legal-holds/${holdId}/review`)
      .set("Authorization", manager.authHeader)
      .send({ reviewDueAt: later.toISOString(), note: "Complaint still open" });

    expect(response.status).toBe(HTTP_STATUS.OK);
    expect(new Date(response.body.data.reviewDueAt).getTime()).toBe(later.getTime());
    expect(
      await prisma.platformAuditLog.count({
        where: { action: PLATFORM_AUDIT_ACTION.LEGAL_HOLD_REVIEW_DATE_CHANGED, targetId: holdId },
      }),
    ).toBe(1);
  });

  it("releases a hold once and refuses to release it again", async () => {
    const { look } = await createHoldablePost();
    const manager = await createHoldManager();
    const holdId = (await openHold(manager.authHeader, look.id)).body.data.id;

    const released = await request(testApp)
      .post(`/api/platform/legal-holds/${holdId}/release`)
      .set("Authorization", manager.authHeader)
      .send({ note: "Complaint withdrawn" });
    const releasedAgain = await request(testApp)
      .post(`/api/platform/legal-holds/${holdId}/release`)
      .set("Authorization", manager.authHeader)
      .send({ note: "Complaint withdrawn" });
    const extended = await request(testApp)
      .patch(`/api/platform/legal-holds/${holdId}/review`)
      .set("Authorization", manager.authHeader)
      .send({ reviewDueAt: addDays(new Date(), REVIEW_IN_DAYS).toISOString(), note: "Too late" });

    expect(released.status).toBe(HTTP_STATUS.OK);
    expect(released.body.data).toMatchObject({
      status: LegalHoldStatus.RELEASED,
      releasedById: manager.userId,
    });
    expect(releasedAgain.status).toBe(HTTP_STATUS.CONFLICT);
    expect(extended.status).toBe(HTTP_STATUS.CONFLICT);
  });

  it("allows a new hold after the previous one was released", async () => {
    const { look } = await createHoldablePost();
    const manager = await createHoldManager();
    const holdId = (await openHold(manager.authHeader, look.id)).body.data.id;
    await request(testApp)
      .post(`/api/platform/legal-holds/${holdId}/release`)
      .set("Authorization", manager.authHeader)
      .send({ note: "Complaint withdrawn" });

    const reopened = await openHold(manager.authHeader, look.id);

    expect(reopened.status).toBe(HTTP_STATUS.CREATED);
  });
});

const findClosure = (userId: string) =>
  prisma.accountClosureRequest.findFirstOrThrow({ where: { userId } });

const findAccountStatus = async (userId: string) =>
  (await prisma.user.findUniqueOrThrow({ where: { id: userId } })).accountStatus;

describe("holding a whole account", () => {
  it("opens and releases a hold on an account", async () => {
    const { closed } = await createHoldablePost();
    const manager = await createHoldManager();

    const opened = await openHold(
      manager.authHeader,
      closed.userId,
      undefined,
      LegalHoldTarget.USER,
    );
    const holdId = opened.body.data.id;
    const released = await request(testApp)
      .post(`/api/platform/legal-holds/${holdId}/release`)
      .set("Authorization", manager.authHeader)
      .send({ note: "Matter closed" });

    expect(opened.status).toBe(HTTP_STATUS.CREATED);
    expect(opened.body.data).toMatchObject({
      targetType: LegalHoldTarget.USER,
      targetId: closed.userId,
    });
    expect(released.body.data.status).toBe(LegalHoldStatus.RELEASED);
  });

  it("refuses a hold on an account that does not exist and on a second active hold", async () => {
    const { closed } = await createHoldablePost();
    const manager = await createHoldManager();

    const missing = await openHold(
      manager.authHeader,
      randomUUID(),
      undefined,
      LegalHoldTarget.USER,
    );
    await openHold(manager.authHeader, closed.userId, undefined, LegalHoldTarget.USER);
    const duplicate = await openHold(
      manager.authHeader,
      closed.userId,
      undefined,
      LegalHoldTarget.USER,
    );

    expect(missing.status).toBe(HTTP_STATUS.NOT_FOUND);
    expect(duplicate.status).toBe(HTTP_STATUS.CONFLICT);
  });

  it("keeps the account's erasure from starting until the hold is released", async () => {
    const { closed, look } = await createHoldablePost();
    const manager = await createHoldManager();
    const holdId = (
      await openHold(manager.authHeader, closed.userId, undefined, LegalHoldTarget.USER)
    ).body.data.id;

    await accountErasureWorker.runSweep();

    expect((await findClosure(closed.userId)).erasureClaimedAt).toBeNull();
    expect(await findAccountStatus(closed.userId)).toBe(AccountStatus.CLOSURE_REQUESTED);

    await request(testApp)
      .post(`/api/platform/legal-holds/${holdId}/release`)
      .set("Authorization", manager.authHeader)
      .send({ note: "Matter closed" });
    await accountErasureWorker.runSweep();

    expect(
      (await prisma.creatorLook.findUniqueOrThrow({ where: { id: look.id } })).erasedAt,
    ).not.toBeNull();
    expect(await findAccountStatus(closed.userId)).toBe(AccountStatus.ERASED);
  });
});

describe("erasing an account that has a legal hold on its content", () => {
  it("does not claim the account while a post is held, and erases everything once it is released", async () => {
    const { closed, look } = await createHoldablePost();
    const otherLook = await createLook(closed.userId, "Ordinary look");
    const manager = await createHoldManager();
    const holdId = (await openHold(manager.authHeader, look.id)).body.data.id;

    await accountErasureWorker.runSweep();

    expect(
      (await prisma.creatorLook.findUniqueOrThrow({ where: { id: otherLook.id } })).caption,
    ).toBe("Ordinary look");
    expect(await findAccountStatus(closed.userId)).toBe(AccountStatus.CLOSURE_REQUESTED);

    await request(testApp)
      .post(`/api/platform/legal-holds/${holdId}/release`)
      .set("Authorization", manager.authHeader)
      .send({ note: "Complaint withdrawn" });
    await accountErasureWorker.runSweep();

    expect(
      (await prisma.creatorLook.findUniqueOrThrow({ where: { id: look.id } })).erasedAt,
    ).not.toBeNull();
    expect(await findAccountStatus(closed.userId)).toBe(AccountStatus.ERASED);
  });

  it("pauses a claimed account when a hold appears, then resumes after the release", async () => {
    const { closed, look } = await createHoldablePost();
    const closure = await findClosure(closed.userId);
    await prisma.$transaction((tx) =>
      accountErasureRepository.claim(
        { requestId: closure.id, userId: closed.userId, now: new Date() },
        tx,
      ),
    );
    const manager = await createHoldManager();
    const holdId = (await openHold(manager.authHeader, look.id)).body.data.id;

    await accountErasureWorker.runSweep();

    expect((await findClosure(closed.userId)).erasureStatus).toBe(AccountErasureStatus.PAUSED);
    expect(
      (await prisma.creatorLook.findUniqueOrThrow({ where: { id: look.id } })).erasedAt,
    ).toBeNull();
    expect(await findAccountStatus(closed.userId)).toBe(AccountStatus.ERASURE_PENDING);

    await request(testApp)
      .post(`/api/platform/legal-holds/${holdId}/release`)
      .set("Authorization", manager.authHeader)
      .send({ note: "Complaint withdrawn" });
    await accountErasureWorker.runSweep();

    expect((await findClosure(closed.userId)).erasureStatus).toBe(AccountErasureStatus.COMPLETED);
    expect(await findAccountStatus(closed.userId)).toBe(AccountStatus.ERASED);
  });
});

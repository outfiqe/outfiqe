import { randomUUID } from "node:crypto";

import request from "supertest";
import { afterEach, beforeEach, describe, expect, it, type MockInstance, vi } from "vitest";

import { prisma } from "#db/prisma.js";
import { AccountErasureStatus } from "#generated/prisma/enums.js";
import { PLATFORM_AUDIT_ACTION } from "#modules/platform-audit/platform-audit.constants.js";
import { storage } from "#storage/storage.js";
import { DEFAULT_TEST_PASSWORD } from "#testing/integration/auth-fixtures.js";
import { createClosedAccountPastReopenWindow } from "#testing/integration/erasure-fixtures.js";
import { testApp } from "#testing/integration/test-app.js";

import { accountErasureWorker } from "./account-erasure.worker.js";
import {
  CLOSED_ACCOUNT_CONTACT_PURPOSE,
  ERASURE_NOTICE_MAX_ATTEMPTS,
} from "./account-privacy.constants.js";
import { resolveClosedAccountEmail } from "./closed-account-contact.js";

const { sendEmailMock } = vi.hoisted(() => ({ sendEmailMock: vi.fn() }));

vi.mock("#lib/email.utils.js", () => ({ sendEmail: sendEmailMock }));

let deleteSpy: MockInstance<typeof storage.delete>;

beforeEach(() => {
  vi.restoreAllMocks();
  deleteSpy = vi.spyOn(storage, "delete").mockResolvedValue(undefined);
  sendEmailMock.mockReset();
  sendEmailMock.mockResolvedValue(true);
});

afterEach(() => {
  deleteSpy.mockRestore();
});

const eraseAccount = async ({ isEmailDelivered }: { isEmailDelivered: boolean }) => {
  const account = await createClosedAccountPastReopenWindow();
  sendEmailMock.mockClear();
  sendEmailMock.mockResolvedValue(isEmailDelivered);
  await accountErasureWorker.runSweep();
  sendEmailMock.mockResolvedValue(true);
  return account;
};

const countContactAudits = (userId: string) =>
  prisma.platformAuditLog.count({
    where: { action: PLATFORM_AUDIT_ACTION.CLOSED_ACCOUNT_CONTACT_USED, targetId: userId },
  });

const findClosure = (userId: string) =>
  prisma.accountClosureRequest.findFirstOrThrow({ where: { userId } });

const listContactAudits = (userId: string) =>
  prisma.platformAuditLog.findMany({
    where: { action: PLATFORM_AUDIT_ACTION.CLOSED_ACCOUNT_CONTACT_USED, targetId: userId },
  });

const listEmailsTo = (address: string) =>
  sendEmailMock.mock.calls.filter(([{ to }]) => to === address);

describe("resolving the contact address of a closed account", () => {
  it("returns the account email before erasure without an audit entry", async () => {
    const account = await createClosedAccountPastReopenWindow();

    const email = await resolveClosedAccountEmail(
      account.userId,
      CLOSED_ACCOUNT_CONTACT_PURPOSE.CLOSURE_PAYOUT_NOTICE,
    );

    expect(email).toBe(account.email);
    expect(await listContactAudits(account.userId)).toHaveLength(0);
  });

  it("returns the retained email after erasure and audits the use without the address", async () => {
    const account = await eraseAccount({ isEmailDelivered: true });

    const email = await resolveClosedAccountEmail(
      account.userId,
      CLOSED_ACCOUNT_CONTACT_PURPOSE.CLOSURE_FINANCIAL_NOTICE,
    );

    expect(email).toBe(account.email);
    const audits = await listContactAudits(account.userId);
    const audit = audits.find(({ metadata }) =>
      JSON.stringify(metadata).includes(CLOSED_ACCOUNT_CONTACT_PURPOSE.CLOSURE_FINANCIAL_NOTICE),
    );
    expect(audit?.metadata).toEqual({
      userId: account.userId,
      purpose: CLOSED_ACCOUNT_CONTACT_PURPOSE.CLOSURE_FINANCIAL_NOTICE,
    });
    expect(JSON.stringify(audit)).not.toContain(account.email);
  });

  it("returns null when no retained record exists", async () => {
    const account = await eraseAccount({ isEmailDelivered: true });
    await prisma.closedAccountIdentity.delete({ where: { userId: account.userId } });
    const auditCountBefore = await countContactAudits(account.userId);

    const email = await resolveClosedAccountEmail(
      account.userId,
      CLOSED_ACCOUNT_CONTACT_PURPOSE.CLOSURE_PAYOUT_NOTICE,
    );

    expect(email).toBeNull();
    expect(await countContactAudits(account.userId)).toBe(auditCountBefore);
  });

  it("never lets the retained email sign in or start a password reset", async () => {
    const account = await eraseAccount({ isEmailDelivered: true });
    const unknownEmail = `unknown-${randomUUID()}@outfiqe.test`;
    sendEmailMock.mockClear();

    const erasedSignIn = await request(testApp)
      .post("/api/auth/login")
      .send({ email: account.email, password: DEFAULT_TEST_PASSWORD });
    const unknownSignIn = await request(testApp)
      .post("/api/auth/login")
      .send({ email: unknownEmail, password: DEFAULT_TEST_PASSWORD });
    const erasedReset = await request(testApp)
      .post("/api/auth/forgot-password")
      .send({ email: account.email });
    const unknownReset = await request(testApp)
      .post("/api/auth/forgot-password")
      .send({ email: unknownEmail });

    expect(erasedSignIn.status).toBe(unknownSignIn.status);
    expect(erasedSignIn.body.code).toBe(unknownSignIn.body.code);
    expect(erasedReset.status).toBe(unknownReset.status);
    expect(erasedReset.body.message).toBe(unknownReset.body.message);
    expect(listEmailsTo(account.email)).toHaveLength(0);
    const { email } = await prisma.user.findUniqueOrThrow({ where: { id: account.userId } });
    expect(email).not.toBe(account.email);
  });
});

describe("the erasure confirmation email", () => {
  it("is sent once to the retained email after the account is erased", async () => {
    const account = await eraseAccount({ isEmailDelivered: true });

    await accountErasureWorker.runSweep();
    await accountErasureWorker.runSweep();

    expect(listEmailsTo(account.email)).toHaveLength(1);
    const closure = await findClosure(account.userId);
    expect(closure.erasureNoticeSentAt).not.toBeNull();
    expect((await listContactAudits(account.userId)).length).toBeGreaterThanOrEqual(1);
  });

  it("is retried after a delivery failure without touching the erasure status", async () => {
    const account = await eraseAccount({ isEmailDelivered: false });
    const failed = await findClosure(account.userId);
    expect(failed.erasureNoticeSentAt).toBeNull();
    expect(failed.erasureStatus).toBe(AccountErasureStatus.COMPLETED);

    await accountErasureWorker.runSweep();

    const closure = await findClosure(account.userId);
    expect(closure.erasureNoticeSentAt).not.toBeNull();
    expect(closure.erasureStatus).toBe(AccountErasureStatus.COMPLETED);
  });

  it("stops retrying after the maximum attempts", async () => {
    const account = await eraseAccount({ isEmailDelivered: false });
    sendEmailMock.mockResolvedValue(false);

    for (let sweep = 0; sweep < ERASURE_NOTICE_MAX_ATTEMPTS + 2; sweep += 1) {
      await accountErasureWorker.runSweep();
    }

    const closure = await findClosure(account.userId);
    expect(closure.erasureNoticeAttempts).toBe(ERASURE_NOTICE_MAX_ATTEMPTS);
    expect(closure.erasureNoticeSentAt).toBeNull();
    expect(closure.erasureStatus).toBe(AccountErasureStatus.COMPLETED);
    expect(listEmailsTo(account.email)).toHaveLength(ERASURE_NOTICE_MAX_ATTEMPTS);
  });

  it("is skipped without retrying when no retained address exists", async () => {
    const account = await eraseAccount({ isEmailDelivered: false });
    await prisma.closedAccountIdentity.delete({ where: { userId: account.userId } });
    sendEmailMock.mockClear();

    await accountErasureWorker.runSweep();
    await accountErasureWorker.runSweep();

    const closure = await findClosure(account.userId);
    expect(closure.erasureNoticeSentAt).not.toBeNull();
    expect(listEmailsTo(account.email)).toHaveLength(0);
  });
});

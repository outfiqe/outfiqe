import { addDays } from "date-fns/addDays";
import { subMinutes } from "date-fns/subMinutes";
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { HTTP_STATUS } from "#constants/http.constants.js";
import { prisma } from "#db/prisma.js";
import { PLATFORM_AUDIT_ACTION } from "#modules/platform-audit/platform-audit.constants.js";
import { storage } from "#storage/storage.js";
import {
  buildBankDetails,
  closeOwedAccountWithPayout,
  createActiveBank,
  createComplianceAdmin,
  createWithdrawalsAdmin,
  findClosure,
  readEmailedTokens,
  rejectClosurePayout,
} from "#test/integration/closure-payout-fixtures.js";
import { testApp } from "#test/integration/test-app.js";

import { accountClosurePayoutService } from "./account-closure.payout.js";
import { accountErasureWorker } from "./account-erasure.worker.js";
import {
  CLOSURE_PAYOUT_LINK_MAX_FAILED_ATTEMPTS,
  CLOSURE_PAYOUT_LINK_VALIDITY_DAYS,
} from "./account-privacy.constants.js";
import { hashClosurePayoutLinkToken } from "./closure-payout-link.token.js";

const { sendEmailMock } = vi.hoisted(() => ({ sendEmailMock: vi.fn() }));

vi.mock("#lib/email.utils.js", () => ({ sendEmail: sendEmailMock }));

const INVALID_LINK_CODE = "CLOSURE_PAYOUT_LINK_INVALID";
const VERIFY_PATH = "/api/account-closure/payout-details/verify";
const SUBMIT_PATH = "/api/account-closure/payout-details";
const VERIFY_LINK_RATE_LIMIT = 10;
const SUBMIT_LINK_RATE_LIMIT = 5;
const MILLISECONDS_PER_MINUTE = 60_000;
const MINUTES_PER_DAY = 24 * 60;
const VALIDITY_MS = CLOSURE_PAYOUT_LINK_VALIDITY_DAYS * MINUTES_PER_DAY * MILLISECONDS_PER_MINUTE;
const FULL_ACCOUNT_NUMBER = "0123456789012";

beforeEach(() => {
  sendEmailMock.mockReset();
  sendEmailMock.mockResolvedValue(true);
});

const verifyToken = (token: string) => request(testApp).post(VERIFY_PATH).send({ token });

const submitDetails = (token: string, bankId: string) =>
  request(testApp)
    .post(SUBMIT_PATH)
    .send({ token, ...buildBankDetails(bankId) });

const setUpRejectedPayout = async () => {
  const { holder, bankAccount, payout } = await closeOwedAccountWithPayout();
  sendEmailMock.mockClear();
  await rejectClosurePayout(payout.id);
  const bank = await createActiveBank();
  const [token] = readEmailedTokens(sendEmailMock);
  if (!token) throw new Error("The rejection email carried no link");
  return { holder, bankAccount, payout, bank, token, closure: await findClosure(holder.userId) };
};

const findLink = (token: string) =>
  prisma.closurePayoutDetailLink.findUniqueOrThrow({
    where: { tokenHash: hashClosurePayoutLinkToken(token) },
  });

const listAuditActions = async (closureRequestId: string) =>
  (
    await prisma.platformAuditLog.findMany({
      where: { targetId: closureRequestId },
      select: { action: true },
    })
  ).map(({ action }) => action);

describe("the link issued when a closure payout is rejected", () => {
  it("is emailed to the holder, expires in 7 days and is stored only as a hash", async () => {
    const { holder, token, closure } = await setUpRejectedPayout();

    const link = await findLink(token);
    const storedRows = await prisma.closurePayoutDetailLink.findMany();

    const rejectionEmail = sendEmailMock.mock.calls.find(([{ body }]) => body.includes(token));
    expect(rejectionEmail?.[0].to).toBe(holder.email);
    expect(link.closureRequestId).toBe(closure.id);
    expect(link.createdById).toBeNull();
    const validityMs = link.expiresAt.getTime() - link.createdAt.getTime();
    expect(Math.abs(validityMs - VALIDITY_MS)).toBeLessThan(MILLISECONDS_PER_MINUTE);
    expect(JSON.stringify(storedRows)).not.toContain(token);
    expect(await listAuditActions(closure.id)).toContain(
      PLATFORM_AUDIT_ACTION.CLOSURE_PAYOUT_LINK_ISSUED,
    );
  });

  it("still reaches the holder at the retained address after erasure", async () => {
    const { holder, payout } = await closeOwedAccountWithPayout();
    const deleteSpy = vi.spyOn(storage, "delete").mockResolvedValue(undefined);
    await accountErasureWorker.runSweep();
    deleteSpy.mockRestore();
    sendEmailMock.mockClear();

    await rejectClosurePayout(payout.id);

    const [token] = readEmailedTokens(sendEmailMock);
    const erasedUser = await prisma.user.findUniqueOrThrow({ where: { id: holder.userId } });
    const linkEmail = sendEmailMock.mock.calls.find(([{ body }]) => body.includes(token ?? ""));
    expect(erasedUser.email).not.toBe(holder.email);
    expect(linkEmail?.[0].to).toBe(holder.email);
  });

  it("is replaced by the next rejection: only the newest link works", async () => {
    const { token, closure } = await setUpRejectedPayout();
    const admin = await createComplianceAdmin();

    const reissued = await request(testApp)
      .post(`/api/platform/account-closure-requests/${closure.id}/payout-detail-link`)
      .set("Authorization", admin.authHeader);
    const [, newestToken] = readEmailedTokens(sendEmailMock);

    expect(reissued.status).toBe(HTTP_STATUS.OK);
    expect(JSON.stringify(reissued.body)).not.toContain(newestToken ?? "");
    expect((await findLink(token)).revokedAt).not.toBeNull();
    expect((await findLink(token)).revokeReason).toBe("replaced");
    expect((await verifyToken(token)).status).toBe(HTTP_STATUS.GONE);
    expect((await verifyToken(newestToken ?? "")).status).toBe(HTTP_STATUS.OK);
    expect(
      await prisma.closurePayoutDetailLink.count({
        where: { closureRequestId: closure.id, usedAt: null, revokedAt: null },
      }),
    ).toBe(1);
  });
});

describe("opening the link", () => {
  it("lists the active banks without a sign-in so the form can offer them", async () => {
    const bank = await createActiveBank();

    const response = await request(testApp).get("/api/account-closure/payout-details/banks");

    expect(response.status).toBe(HTTP_STATUS.OK);
    expect(response.body.data.map(({ id }: { id: string }) => id)).toContain(bank.id);
  });

  it("confirms a valid link without returning anything personal and audits it", async () => {
    const { token, closure } = await setUpRejectedPayout();

    const response = await verifyToken(token);

    expect(response.status).toBe(HTTP_STATUS.OK);
    expect(response.body.data).toEqual({ valid: true });
    expect(await listAuditActions(closure.id)).toContain(
      PLATFORM_AUDIT_ACTION.CLOSURE_PAYOUT_LINK_OPENED,
    );
  });

  it("answers wrong, expired, used, revoked and unblocked links identically", async () => {
    const wrong = await verifyToken("not-a-real-token");

    const expired = await setUpRejectedPayout();
    await prisma.closurePayoutDetailLink.update({
      where: { tokenHash: hashClosurePayoutLinkToken(expired.token) },
      data: { expiresAt: subMinutes(new Date(), 1) },
    });
    const used = await setUpRejectedPayout();
    await submitDetails(used.token, used.bank.id);
    const revoked = await setUpRejectedPayout();
    await prisma.closurePayoutDetailLink.update({
      where: { tokenHash: hashClosurePayoutLinkToken(revoked.token) },
      data: { revokedAt: new Date() },
    });
    const unblocked = await setUpRejectedPayout();
    await prisma.accountClosureRequest.update({
      where: { id: unblocked.closure.id },
      data: { payoutBlockedAt: null },
    });

    const responses = [
      wrong,
      await verifyToken(expired.token),
      await verifyToken(used.token),
      await verifyToken(revoked.token),
      await verifyToken(unblocked.token),
    ];

    for (const response of responses) {
      expect(response.status).toBe(HTTP_STATUS.GONE);
      expect(response.body).toEqual(wrong.body);
    }
    expect(wrong.body.code).toBe(INVALID_LINK_CODE);
  });

  it("is rate limited per link", async () => {
    const { token } = await setUpRejectedPayout();

    const statuses: number[] = [];
    for (let attempt = 0; attempt <= VERIFY_LINK_RATE_LIMIT; attempt += 1) {
      statuses.push((await verifyToken(token)).status);
    }

    expect(statuses.at(-1)).toBe(HTTP_STATUS.TOO_MANY_REQUESTS);
    expect(statuses.slice(0, VERIFY_LINK_RATE_LIMIT)).not.toContain(HTTP_STATUS.TOO_MANY_REQUESTS);
  });
});

describe("submitting new bank details", () => {
  it("saves an unverified account as the payout account and uses up the link", async () => {
    const { holder, token, closure, bank } = await setUpRejectedPayout();

    const response = await submitDetails(token, bank.id);

    expect(response.status).toBe(HTTP_STATUS.CREATED);
    expect(JSON.stringify(response.body)).not.toContain(FULL_ACCOUNT_NUMBER);
    const updatedClosure = await findClosure(holder.userId);
    const savedAccount = await prisma.bankAccount.findUniqueOrThrow({
      where: { id: updatedClosure.payoutBankAccountId ?? "" },
    });
    expect(savedAccount).toMatchObject({
      userId: holder.userId,
      bankId: bank.id,
      isVerified: false,
      isDefault: false,
      accountNumberLast4: "9012",
    });
    expect(savedAccount.accountNumberCiphertext).not.toContain(FULL_ACCOUNT_NUMBER);
    expect(updatedClosure.payoutBlockedAt).not.toBeNull();
    expect((await findLink(token)).usedAt).not.toBeNull();
    expect(await listAuditActions(closure.id)).toContain(
      PLATFORM_AUDIT_ACTION.CLOSURE_PAYOUT_LINK_USED,
    );
  });

  it("works only once", async () => {
    const { token, bank } = await setUpRejectedPayout();

    const first = await submitDetails(token, bank.id);
    const second = await submitDetails(token, bank.id);

    expect(first.status).toBe(HTTP_STATUS.CREATED);
    expect(second.status).toBe(HTTP_STATUS.GONE);
    expect(second.body.code).toBe(INVALID_LINK_CODE);
  });

  it("lets exactly one of two simultaneous submissions through", async () => {
    const { holder, token, bank } = await setUpRejectedPayout();
    const accountsBefore = await prisma.bankAccount.count({ where: { userId: holder.userId } });

    const responses = await Promise.all([
      submitDetails(token, bank.id),
      submitDetails(token, bank.id),
    ]);

    expect(responses.map(({ status }) => status).sort()).toEqual([
      HTTP_STATUS.CREATED,
      HTTP_STATUS.GONE,
    ]);
    expect(await prisma.bankAccount.count({ where: { userId: holder.userId } })).toBe(
      accountsBefore + 1,
    );
  });

  it("refuses an expired link", async () => {
    const { token, bank } = await setUpRejectedPayout();
    await prisma.closurePayoutDetailLink.update({
      where: { tokenHash: hashClosurePayoutLinkToken(token) },
      data: { expiresAt: addDays(new Date(), -1) },
    });

    const response = await submitDetails(token, bank.id);

    expect(response.status).toBe(HTTP_STATUS.GONE);
    expect(response.body.code).toBe(INVALID_LINK_CODE);
  });

  it("keeps the link usable after a field error", async () => {
    const { token, bank } = await setUpRejectedPayout();

    const mismatched = await request(testApp)
      .post(SUBMIT_PATH)
      .send({ token, ...buildBankDetails(bank.id), confirmAccountNumber: "999999" });
    const unknownBank = await submitDetails(token, "00000000-0000-4000-8000-000000000001");
    const valid = await submitDetails(token, bank.id);

    expect(mismatched.status).toBe(HTTP_STATUS.UNPROCESSABLE_ENTITY);
    expect(unknownBank.status).toBe(HTTP_STATUS.NOT_FOUND);
    expect(valid.status).toBe(HTTP_STATUS.CREATED);
  });

  it("counts attempts against a link whose payout is no longer waiting, then stops accepting it", async () => {
    const { token, bank, closure } = await setUpRejectedPayout();
    await prisma.accountClosureRequest.update({
      where: { id: closure.id },
      data: { payoutBlockedAt: null },
    });

    await submitDetails(token, bank.id);
    await prisma.accountClosureRequest.update({
      where: { id: closure.id },
      data: { payoutBlockedAt: new Date() },
    });
    await prisma.closurePayoutDetailLink.update({
      where: { tokenHash: hashClosurePayoutLinkToken(token) },
      data: { failedAttempts: CLOSURE_PAYOUT_LINK_MAX_FAILED_ATTEMPTS },
    });
    const afterTooManyAttempts = await submitDetails(token, bank.id);

    expect(afterTooManyAttempts.status).toBe(HTTP_STATUS.GONE);
    expect((await findLink(token)).usedAt).toBeNull();
    const rejectedAudits = await prisma.platformAuditLog.findMany({
      where: {
        targetId: closure.id,
        action: PLATFORM_AUDIT_ACTION.CLOSURE_PAYOUT_LINK_ATTEMPT_REJECTED,
      },
    });
    expect(rejectedAudits.length).toBeGreaterThanOrEqual(1);
    expect(JSON.stringify(rejectedAudits)).not.toContain(token);
  });

  it("is rate limited per link", async () => {
    const { token } = await setUpRejectedPayout();
    const unknownBankId = "00000000-0000-4000-8000-000000000001";

    const statuses: number[] = [];
    for (let attempt = 0; attempt <= SUBMIT_LINK_RATE_LIMIT; attempt += 1) {
      statuses.push((await submitDetails(token, unknownBankId)).status);
    }

    expect(statuses.at(-1)).toBe(HTTP_STATUS.TOO_MANY_REQUESTS);
  });

  it("never writes the account number or the token to any audit entry", async () => {
    const { token, bank, closure } = await setUpRejectedPayout();
    await verifyToken(token);
    await submitDetails(token, bank.id);

    const audits = await prisma.platformAuditLog.findMany({ where: { targetId: closure.id } });

    const serialized = JSON.stringify(audits);
    expect(serialized).not.toContain(FULL_ACCOUNT_NUMBER);
    expect(serialized).not.toContain(token);
    expect(serialized).toContain("9012");
  });
});

describe("resuming the payout", () => {
  it("waits for staff to verify the new account before clearing the block", async () => {
    const { holder, token, bank } = await setUpRejectedPayout();
    await submitDetails(token, bank.id);
    await accountClosurePayoutService.createDuePayouts();
    const requestsBeforeVerification = await prisma.withdrawRequest.count({
      where: { creatorId: holder.userId },
    });
    const { payoutBankAccountId } = await findClosure(holder.userId);

    const admin = await createWithdrawalsAdmin();
    const verified = await request(testApp)
      .patch(`/api/bank-accounts/${payoutBankAccountId}/verify`)
      .set("Authorization", admin.authHeader);
    const afterVerification = await findClosure(holder.userId);
    await accountClosurePayoutService.createDuePayouts();

    expect(requestsBeforeVerification).toBe(1);
    expect(verified.status).toBe(HTTP_STATUS.OK);
    expect(afterVerification.payoutBlockedAt).toBeNull();
    const newestPayout = await prisma.withdrawRequest.findFirstOrThrow({
      where: { creatorId: holder.userId },
      orderBy: { createdAt: "desc" },
    });
    expect(newestPayout.bankAccountId).toBe(payoutBankAccountId);
    expect(await prisma.withdrawRequest.count({ where: { creatorId: holder.userId } })).toBe(2);
  });

  it("is not unblocked by verifying an account that is not the payout account", async () => {
    const { holder, token, bank } = await setUpRejectedPayout();
    await submitDetails(token, bank.id);
    const unrelatedAccount = await prisma.bankAccount.create({
      data: {
        userId: holder.userId,
        bankId: bank.id,
        accountName: "Asha Gurung",
        accountNumberCiphertext: "fake.fake.fake",
        accountNumberLast4: "5555",
        branchName: "Branch",
      },
    });

    const admin = await createWithdrawalsAdmin();
    await request(testApp)
      .patch(`/api/bank-accounts/${unrelatedAccount.id}/verify`)
      .set("Authorization", admin.authHeader);

    expect((await findClosure(holder.userId)).payoutBlockedAt).not.toBeNull();
  });
});

const findPayoutDetailsInList = async (closureId: string, authHeader: string) => {
  const response = await request(testApp)
    .get("/api/platform/account-closure-requests?status=COMPLETED")
    .set("Authorization", authHeader);
  const listed = response.body.data.requests.find(({ id }: { id: string }) => id === closureId);
  return listed?.payoutDetails;
};

describe("payout details state in the admin closure list", () => {
  it("shows a blocked closure with its active link and expiry", async () => {
    const { token, closure } = await setUpRejectedPayout();
    const admin = await createComplianceAdmin();
    const link = await findLink(token);

    const payoutDetails = await findPayoutDetailsInList(closure.id, admin.authHeader);

    expect(payoutDetails).toEqual({
      isAwaitingNewDetails: true,
      hasActiveLink: true,
      activeLinkExpiresAt: link.expiresAt.toISOString(),
    });
    expect(JSON.stringify(payoutDetails)).not.toContain(token);
  });

  it("shows a blocked closure with no link once the link is revoked", async () => {
    const { token, closure } = await setUpRejectedPayout();
    const admin = await createComplianceAdmin();
    await prisma.closurePayoutDetailLink.update({
      where: { tokenHash: hashClosurePayoutLinkToken(token) },
      data: { revokedAt: new Date() },
    });

    const payoutDetails = await findPayoutDetailsInList(closure.id, admin.authHeader);

    expect(payoutDetails).toEqual({
      isAwaitingNewDetails: true,
      hasActiveLink: false,
      activeLinkExpiresAt: null,
    });
  });

  it("does not wait for details once the payout is no longer blocked", async () => {
    const { closure } = await setUpRejectedPayout();
    const admin = await createComplianceAdmin();
    await prisma.accountClosureRequest.update({
      where: { id: closure.id },
      data: { payoutBlockedAt: null },
    });

    const payoutDetails = await findPayoutDetailsInList(closure.id, admin.authHeader);

    expect(payoutDetails.isAwaitingNewDetails).toBe(false);
  });
});

describe("staff control of the link", () => {
  it("refuses to issue a link while the payout is not waiting for details", async () => {
    const { closure } = await setUpRejectedPayout();
    await prisma.accountClosureRequest.update({
      where: { id: closure.id },
      data: { payoutBlockedAt: null },
    });
    const admin = await createComplianceAdmin();

    const response = await request(testApp)
      .post(`/api/platform/account-closure-requests/${closure.id}/payout-detail-link`)
      .set("Authorization", admin.authHeader);

    expect(response.status).toBe(HTTP_STATUS.CONFLICT);
  });

  it("revokes the active link with a reason and audits it", async () => {
    const { token, closure } = await setUpRejectedPayout();
    const admin = await createComplianceAdmin();
    const revokePath = `/api/platform/account-closure-requests/${closure.id}/payout-detail-link/revoke`;

    const withoutReason = await request(testApp)
      .post(revokePath)
      .set("Authorization", admin.authHeader)
      .send({});
    const revoked = await request(testApp)
      .post(revokePath)
      .set("Authorization", admin.authHeader)
      .send({ reason: "Holder asked us to stop" });
    const revokedAgain = await request(testApp)
      .post(revokePath)
      .set("Authorization", admin.authHeader)
      .send({ reason: "Holder asked us to stop" });

    expect(withoutReason.status).toBe(HTTP_STATUS.UNPROCESSABLE_ENTITY);
    expect(revoked.status).toBe(HTTP_STATUS.OK);
    expect(revokedAgain.status).toBe(HTTP_STATUS.NOT_FOUND);
    const link = await findLink(token);
    expect(link).toMatchObject({
      revokeReason: "Holder asked us to stop",
      revokedById: admin.userId,
    });
    expect((await verifyToken(token)).status).toBe(HTTP_STATUS.GONE);
    const audit = await prisma.platformAuditLog.findFirstOrThrow({
      where: { targetId: closure.id, action: PLATFORM_AUDIT_ACTION.CLOSURE_PAYOUT_LINK_REVOKED },
    });
    expect(audit.actorUserId).toBe(admin.userId);
  });

  it("audits a staff-issued link under the staff member and revokes it when the email fails", async () => {
    const { closure } = await setUpRejectedPayout();
    const admin = await createComplianceAdmin();
    sendEmailMock.mockResolvedValue(false);

    const response = await request(testApp)
      .post(`/api/platform/account-closure-requests/${closure.id}/payout-detail-link`)
      .set("Authorization", admin.authHeader);

    expect(response.status).toBe(HTTP_STATUS.SERVICE_UNAVAILABLE);
    expect(
      await prisma.closurePayoutDetailLink.count({
        where: { closureRequestId: closure.id, usedAt: null, revokedAt: null },
      }),
    ).toBe(0);
    const issuedAudit = await prisma.platformAuditLog.findFirstOrThrow({
      where: {
        targetId: closure.id,
        action: PLATFORM_AUDIT_ACTION.CLOSURE_PAYOUT_LINK_ISSUED,
        actorUserId: admin.userId,
      },
    });
    expect(issuedAudit.metadata).toMatchObject({ issuedBy: "STAFF" });
  });
});

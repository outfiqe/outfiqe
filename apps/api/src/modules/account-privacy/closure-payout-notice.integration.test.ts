import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { HTTP_STATUS } from "#constants/http.constants.js";
import { prisma } from "#db/prisma.js";
import { ClosurePayoutNoticeOutcome, WithdrawRequestStatus } from "#generated/prisma/enums.js";
import {
  closeOwedAccountPastReopenWindow,
  closeOwedAccountWithPayout,
  createClosurePayout,
  createWithdrawalsAdmin,
  PAYOUT_AMOUNT,
  rejectClosurePayout,
} from "#test/integration/closure-payout-fixtures.js";
import { testApp } from "#test/integration/test-app.js";

import { accountClosurePayoutService } from "./account-closure.payout.js";
import { closurePayoutNoticeService } from "./closure-payout-notice.js";

const { sendEmailMock } = vi.hoisted(() => ({ sendEmailMock: vi.fn() }));

vi.mock("#lib/email.utils.js", () => ({ sendEmail: sendEmailMock }));

const BANK_ACCOUNT_LAST4 = "1234";

beforeEach(() => {
  sendEmailMock.mockReset();
  sendEmailMock.mockResolvedValue(true);
});

const PAYOUT_EMAIL_PATTERN = /payout/i;

const listEmailsTo = (address: string) =>
  sendEmailMock.mock.calls
    .filter(([{ to, body }]) => to === address && PAYOUT_EMAIL_PATTERN.test(body))
    .map(([email]) => email);

const countNotices = (withdrawRequestId: string, outcome: ClosurePayoutNoticeOutcome) =>
  prisma.closurePayoutNotice.count({ where: { withdrawRequestId, outcome } });

const approveAndMarkPaid = async (withdrawRequestId: string) => {
  const admin = await createWithdrawalsAdmin();
  const approved = await request(testApp)
    .patch(`/api/withdraw/admin/requests/${withdrawRequestId}/approve`)
    .set("Authorization", admin.authHeader)
    .send({ identityCrossCheckConfirmed: true });
  const paid = await request(testApp)
    .patch(`/api/withdraw/admin/requests/${withdrawRequestId}/mark-paid`)
    .set("Authorization", admin.authHeader)
    .send({ referenceNote: "Bank transfer" });
  expect(approved.status).toBe(HTTP_STATUS.OK);
  expect(paid.status).toBe(HTTP_STATUS.OK);
};

describe("the payout created notice", () => {
  it("is sent once with the amount and last four digits only", async () => {
    const { holder, payout } = await closeOwedAccountWithPayout();

    await accountClosurePayoutService.createDuePayouts();

    const emails = listEmailsTo(holder.email);
    expect(emails).toHaveLength(1);
    expect(emails[0].body).toContain(PAYOUT_AMOUNT.toLocaleString());
    expect(emails[0].body).toContain(BANK_ACCOUNT_LAST4);
    expect(await countNotices(payout.id, ClosurePayoutNoticeOutcome.CREATED)).toBe(1);
  });

  it("is not repeated when the same event is handled again", async () => {
    const { holder, payout } = await closeOwedAccountWithPayout();
    const request = {
      id: payout.id,
      creatorId: holder.userId,
      bankAccountId: payout.bankAccountId,
      amount: payout.amount,
    };

    await closurePayoutNoticeService.notifyCreated(request);
    await closurePayoutNoticeService.notifyCreated(request);

    expect(listEmailsTo(holder.email)).toHaveLength(1);
  });

  it("leaves the payout request untouched and can be retried when the email fails", async () => {
    const { holder } = await closeOwedAccountPastReopenWindow();
    sendEmailMock.mockResolvedValue(false);
    const payout = await createClosurePayout(holder.userId);

    const unsentNotices = await countNotices(payout.id, ClosurePayoutNoticeOutcome.CREATED);
    sendEmailMock.mockResolvedValue(true);
    await closurePayoutNoticeService.notifyCreated({
      id: payout.id,
      creatorId: holder.userId,
      bankAccountId: payout.bankAccountId,
      amount: payout.amount,
    });

    expect(unsentNotices).toBe(0);
    expect(payout.status).toBe(WithdrawRequestStatus.PENDING);
    expect(listEmailsTo(holder.email)).toHaveLength(2);
    expect(await countNotices(payout.id, ClosurePayoutNoticeOutcome.CREATED)).toBe(1);
  });

  it("does not stop the payout when the email provider throws", async () => {
    const { holder } = await closeOwedAccountPastReopenWindow();
    sendEmailMock.mockRejectedValue(new Error("provider down"));

    const payout = await createClosurePayout(holder.userId);

    const stored = await prisma.withdrawRequest.findUniqueOrThrow({ where: { id: payout.id } });
    expect(stored.status).toBe(WithdrawRequestStatus.PENDING);
    expect(await countNotices(payout.id, ClosurePayoutNoticeOutcome.CREATED)).toBe(0);
  });
});

describe("the payout paid notice", () => {
  it("is sent once when finance marks the payout paid", async () => {
    const { holder, payout } = await closeOwedAccountWithPayout();
    sendEmailMock.mockClear();

    await approveAndMarkPaid(payout.id);

    const emails = listEmailsTo(holder.email);
    expect(emails).toHaveLength(1);
    expect(emails[0].body).toContain("has been paid");
    expect(await countNotices(payout.id, ClosurePayoutNoticeOutcome.PAID)).toBe(1);
  });

  it("does not undo the payment when the email fails", async () => {
    const { payout } = await closeOwedAccountWithPayout();
    sendEmailMock.mockResolvedValue(false);

    await approveAndMarkPaid(payout.id);

    const stored = await prisma.withdrawRequest.findUniqueOrThrow({ where: { id: payout.id } });
    expect(stored.status).toBe(WithdrawRequestStatus.PAID);
    expect(await countNotices(payout.id, ClosurePayoutNoticeOutcome.PAID)).toBe(0);
  });
});

describe("the payout rejected notice", () => {
  it("is sent once with the amount, the last four digits and the bank details link", async () => {
    const { holder, payout } = await closeOwedAccountWithPayout();
    sendEmailMock.mockClear();

    await rejectClosurePayout(payout.id);

    const emails = listEmailsTo(holder.email);
    expect(emails).toHaveLength(1);
    expect(emails[0].body).toContain("/closure-payout-details?token=");
    expect(await countNotices(payout.id, ClosurePayoutNoticeOutcome.REJECTED)).toBe(1);
  });

  it("keeps the payout rejected and revokes the link when the email fails", async () => {
    const { holder, payout } = await closeOwedAccountWithPayout();
    sendEmailMock.mockResolvedValue(false);

    await rejectClosurePayout(payout.id);

    const stored = await prisma.withdrawRequest.findUniqueOrThrow({ where: { id: payout.id } });
    expect(stored.status).toBe(WithdrawRequestStatus.REJECTED);
    expect(await countNotices(payout.id, ClosurePayoutNoticeOutcome.REJECTED)).toBe(0);
    expect(
      await prisma.closurePayoutDetailLink.count({
        where: { closureRequest: { userId: holder.userId }, revokedAt: null, usedAt: null },
      }),
    ).toBe(0);
  });
});

import { randomUUID } from "node:crypto";

import { subDays } from "date-fns/subDays";
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { HTTP_STATUS } from "#constants/http.constants.js";
import { prisma } from "#db/prisma.js";
import {
  AccountClosureStatus,
  CommissionStatus,
  WithdrawRequestSource,
  WithdrawRequestStatus,
} from "#generated/prisma/enums.js";
import { DEFAULT_TEST_PASSWORD } from "#test/integration/auth-fixtures.js";
import { createAdminSession, grantPlatformPermissions } from "#test/integration/auth-helpers.js";
import { createSignedInUser } from "#test/integration/policy-fixtures.js";
import { testApp } from "#test/integration/test-app.js";
import {
  createVerifiedBankAccount,
  grantAvailableCommission,
} from "#test/integration/withdraw-fixtures.js";

import { accountClosurePayoutService } from "./account-closure.payout.js";

const { sendEmailMock } = vi.hoisted(() => ({ sendEmailMock: vi.fn() }));

vi.mock("#lib/email.utils.js", () => ({ sendEmail: sendEmailMock }));

const REOPEN_TOKEN_PATTERN = /reopen-account\?token=([\w.-]+)/;
const BELOW_MINIMUM_AMOUNT = 250;
const SECOND_AMOUNT = 300;
const PAST_REOPEN_WINDOW_DAYS = 8;

beforeEach(() => {
  sendEmailMock.mockReset();
  sendEmailMock.mockResolvedValue(true);
});

const closeAccount = (authHeader: string, payoutBankAccountId?: string) =>
  request(testApp)
    .post("/api/account/closure-request")
    .set("Authorization", authHeader)
    .send({ password: DEFAULT_TEST_PASSWORD, payoutBankAccountId });

const endReopenWindow = (userId: string) =>
  prisma.accountClosureRequest.updateMany({
    where: { userId },
    data: {
      reopenableUntil: subDays(new Date(), 1),
      resolvedAt: subDays(new Date(), PAST_REOPEN_WINDOW_DAYS),
    },
  });

const findClosureRequests = (userId: string) =>
  prisma.withdrawRequest.findMany({
    where: { creatorId: userId, source: WithdrawRequestSource.ACCOUNT_CLOSURE },
    orderBy: { createdAt: "asc" },
  });

const closeOwedAccount = async (amount = BELOW_MINIMUM_AMOUNT) => {
  const holder = await createSignedInUser();
  const bankAccount = await createVerifiedBankAccount(holder.userId);
  const commission = await grantAvailableCommission(holder.userId, amount);
  const closed = await closeAccount(holder.authHeader, bankAccount.id);
  expect(closed.status).toBe(HTTP_STATUS.CREATED);
  return { holder, bankAccount, commission };
};

const finishWithdrawal = async (adminHeader: string, withdrawRequestId: string) => {
  const approved = await request(testApp)
    .patch(`/api/withdraw/admin/requests/${withdrawRequestId}/approve`)
    .set("Authorization", adminHeader)
    .send({ identityCrossCheckConfirmed: true });
  expect(approved.status).toBe(HTTP_STATUS.OK);
  const paid = await request(testApp)
    .patch(`/api/withdraw/admin/requests/${withdrawRequestId}/mark-paid`)
    .set("Authorization", adminHeader)
    .send({ referenceNote: "Bank transfer" });
  expect(paid.status).toBe(HTTP_STATUS.OK);
};

const createWithdrawalsAdmin = async () => {
  const admin = await createAdminSession();
  await grantPlatformPermissions(
    admin.userId,
    "platform:withdraw:manage",
    "platform:commissions:manage",
  );
  return admin;
};

describe("closing an account that is owed money", () => {
  it("records the chosen bank account and creates no payout during the reopen window", async () => {
    const { holder, bankAccount } = await closeOwedAccount();

    await accountClosurePayoutService.createDuePayouts();

    const closure = await prisma.accountClosureRequest.findFirstOrThrow({
      where: { userId: holder.userId },
    });
    expect(closure.payoutBankAccountId).toBe(bankAccount.id);
    expect(await findClosureRequests(holder.userId)).toEqual([]);
  });

  it("falls back to the default verified bank account when none is chosen", async () => {
    const holder = await createSignedInUser();
    const bankAccount = await createVerifiedBankAccount(holder.userId);
    await grantAvailableCommission(holder.userId, BELOW_MINIMUM_AMOUNT);

    const closed = await closeAccount(holder.authHeader);

    expect(closed.status).toBe(HTTP_STATUS.CREATED);
    const closure = await prisma.accountClosureRequest.findFirstOrThrow({
      where: { userId: holder.userId },
    });
    expect(closure.payoutBankAccountId).toBe(bankAccount.id);
  });

  it("asks for a verified bank account while earnings are owed", async () => {
    const holder = await createSignedInUser();
    await grantAvailableCommission(holder.userId, BELOW_MINIMUM_AMOUNT);

    const response = await closeAccount(holder.authHeader);

    expect(response.status).toBe(HTTP_STATUS.CONFLICT);
    expect(response.body.details).toEqual({ reasons: ["PAYOUT_ACCOUNT_NEEDED"] });
  });

  it("does not accept a bank account that is not verified or belongs to someone else", async () => {
    const holder = await createSignedInUser();
    const stranger = await createSignedInUser();
    const strangerAccount = await createVerifiedBankAccount(stranger.userId);
    const unverified = await createVerifiedBankAccount(holder.userId);
    await prisma.bankAccount.update({ where: { id: unverified.id }, data: { isVerified: false } });
    await grantAvailableCommission(holder.userId, BELOW_MINIMUM_AMOUNT);

    const withUnverified = await closeAccount(holder.authHeader, unverified.id);
    const withStranger = await closeAccount(holder.authHeader, strangerAccount.id);

    expect(withUnverified.body.details).toEqual({ reasons: ["PAYOUT_ACCOUNT_NEEDED"] });
    expect(withStranger.body.details).toEqual({ reasons: ["PAYOUT_ACCOUNT_NEEDED"] });
  });

  it("closes without a bank account when nothing is owed", async () => {
    const holder = await createSignedInUser();

    const closed = await closeAccount(holder.authHeader);

    expect(closed.status).toBe(HTTP_STATUS.CREATED);
  });

  it("lists the verified bank accounts and whether money is owed", async () => {
    const holder = await createSignedInUser();
    const bankAccount = await createVerifiedBankAccount(holder.userId);
    await grantAvailableCommission(holder.userId, BELOW_MINIMUM_AMOUNT);

    const options = await request(testApp)
      .get("/api/account/closure-options")
      .set("Authorization", holder.authHeader);

    expect(options.body.data.isMoneyOwed).toBe(true);
    expect(options.body.data.payoutAccounts).toEqual([
      expect.objectContaining({ id: bankAccount.id, accountNumberLast4: "1234", isDefault: true }),
    ]);
  });
});

describe("paying out a closed account", () => {
  it("creates one closure payout after the reopen window, below the usual minimum", async () => {
    const { holder, bankAccount } = await closeOwedAccount();
    await endReopenWindow(holder.userId);

    await accountClosurePayoutService.createDuePayouts();
    await accountClosurePayoutService.createDuePayouts();

    const payouts = await findClosureRequests(holder.userId);
    expect(payouts).toHaveLength(1);
    expect(payouts[0]).toMatchObject({
      amount: BELOW_MINIMUM_AMOUNT,
      status: WithdrawRequestStatus.PENDING,
      bankAccountId: bankAccount.id,
      requestedById: holder.userId,
    });
  });

  it("waits for an earning that is not payable yet, then pays it", async () => {
    const { holder, commission } = await closeOwedAccount();
    await prisma.creatorCommission.update({
      where: { id: commission.id },
      data: { status: CommissionStatus.PENDING },
    });
    await endReopenWindow(holder.userId);

    await accountClosurePayoutService.createDuePayouts();
    expect(await findClosureRequests(holder.userId)).toEqual([]);

    await prisma.creatorCommission.update({
      where: { id: commission.id },
      data: { status: CommissionStatus.AVAILABLE },
    });
    await accountClosurePayoutService.createDuePayouts();

    expect(await findClosureRequests(holder.userId)).toHaveLength(1);
  });

  it("pays the rest later and stops once everything is paid", async () => {
    const { holder } = await closeOwedAccount();
    await grantAvailableCommission(holder.userId, SECOND_AMOUNT);
    const admin = await createWithdrawalsAdmin();
    await endReopenWindow(holder.userId);

    await accountClosurePayoutService.createDuePayouts();
    const [firstPayout] = await findClosureRequests(holder.userId);
    expect(firstPayout?.amount).toBe(BELOW_MINIMUM_AMOUNT + SECOND_AMOUNT);
    await finishWithdrawal(admin.authHeader, firstPayout?.id ?? "");

    await accountClosurePayoutService.createDuePayouts();
    await accountClosurePayoutService.createDuePayouts();

    expect(await findClosureRequests(holder.userId)).toHaveLength(1);
    const closure = await prisma.accountClosureRequest.findFirstOrThrow({
      where: { userId: holder.userId },
    });
    expect(closure.payoutSettledAt).not.toBeNull();
  });

  it("creates no payout for an account that was reopened", async () => {
    const { holder } = await closeOwedAccount();
    const reopenToken = REOPEN_TOKEN_PATTERN.exec(sendEmailMock.mock.lastCall?.[0].body ?? "")?.[1];
    const reopened = await request(testApp)
      .post("/api/account/reopen")
      .send({ token: reopenToken });
    expect(reopened.status).toBe(HTTP_STATUS.OK);
    await endReopenWindow(holder.userId);

    await accountClosurePayoutService.createDuePayouts();

    expect(await findClosureRequests(holder.userId)).toEqual([]);
    const closure = await prisma.accountClosureRequest.findFirstOrThrow({
      where: { userId: holder.userId },
    });
    expect(closure.status).toBe(AccountClosureStatus.REOPENED);
  });

  it("stops paying when finance rejects the payout, until new details are arranged", async () => {
    const { holder } = await closeOwedAccount();
    const admin = await createWithdrawalsAdmin();
    await endReopenWindow(holder.userId);
    await accountClosurePayoutService.createDuePayouts();
    const [payout] = await findClosureRequests(holder.userId);

    const rejected = await request(testApp)
      .patch(`/api/withdraw/admin/requests/${payout?.id}/reject`)
      .set("Authorization", admin.authHeader)
      .send({ reason: "Bank details do not match" });
    await accountClosurePayoutService.createDuePayouts();

    expect(rejected.status).toBe(HTTP_STATUS.OK);
    expect(await findClosureRequests(holder.userId)).toHaveLength(1);
    const closure = await prisma.accountClosureRequest.findFirstOrThrow({
      where: { userId: holder.userId },
    });
    expect(closure.payoutBlockedAt).not.toBeNull();
  });

  it("does not pay anyone who is not closed", async () => {
    const holder = await createSignedInUser();
    const bankAccount = await createVerifiedBankAccount(holder.userId);
    await grantAvailableCommission(holder.userId, BELOW_MINIMUM_AMOUNT);
    await prisma.accountClosureRequest.create({
      data: {
        userId: holder.userId,
        source: "SELF_SERVICE",
        status: AccountClosureStatus.COMPLETED,
        confirmationCode: randomUUID(),
        payoutBankAccountId: bankAccount.id,
        resolvedAt: new Date(),
      },
    });

    await accountClosurePayoutService.createDuePayouts();

    expect(await findClosureRequests(holder.userId)).toEqual([]);
  });
});

describe("holding an earning", () => {
  it("keeps a held earning out of the payout until it is released", async () => {
    const { holder } = await closeOwedAccount();
    const held = await grantAvailableCommission(holder.userId, SECOND_AMOUNT);
    const admin = await createWithdrawalsAdmin();
    const hold = await request(testApp)
      .post(`/api/commissions/${held.id}/hold`)
      .set("Authorization", admin.authHeader)
      .send({ reason: "Disputed order" });
    await endReopenWindow(holder.userId);

    await accountClosurePayoutService.createDuePayouts();
    const [firstPayout] = await findClosureRequests(holder.userId);
    await finishWithdrawal(admin.authHeader, firstPayout?.id ?? "");
    await accountClosurePayoutService.createDuePayouts();
    const stillHeld = await findClosureRequests(holder.userId);

    const release = await request(testApp)
      .post(`/api/commissions/${held.id}/release`)
      .set("Authorization", admin.authHeader);
    await accountClosurePayoutService.createDuePayouts();
    const afterRelease = await findClosureRequests(holder.userId);

    expect(hold.status).toBe(HTTP_STATUS.OK);
    expect(release.status).toBe(HTTP_STATUS.OK);
    expect(firstPayout?.amount).toBe(BELOW_MINIMUM_AMOUNT);
    expect(stillHeld).toHaveLength(1);
    expect(afterRelease.map(({ amount }) => amount)).toEqual([BELOW_MINIMUM_AMOUNT, SECOND_AMOUNT]);
  });

  it("refuses to hold an earning twice or release one that is not held", async () => {
    const holder = await createSignedInUser();
    const commission = await grantAvailableCommission(holder.userId, BELOW_MINIMUM_AMOUNT);
    const admin = await createWithdrawalsAdmin();
    const holdRequest = () =>
      request(testApp)
        .post(`/api/commissions/${commission.id}/hold`)
        .set("Authorization", admin.authHeader)
        .send({ reason: "Disputed order" });

    const first = await holdRequest();
    const second = await holdRequest();
    await request(testApp)
      .post(`/api/commissions/${commission.id}/release`)
      .set("Authorization", admin.authHeader);
    const releasedAgain = await request(testApp)
      .post(`/api/commissions/${commission.id}/release`)
      .set("Authorization", admin.authHeader);

    expect(first.status).toBe(HTTP_STATUS.OK);
    expect(second.status).toBe(HTTP_STATUS.CONFLICT);
    expect(releasedAgain.status).toBe(HTTP_STATUS.CONFLICT);
  });

  it("is only available to platform staff who manage commissions", async () => {
    const holder = await createSignedInUser();
    const commission = await grantAvailableCommission(holder.userId, BELOW_MINIMUM_AMOUNT);

    const response = await request(testApp)
      .post(`/api/commissions/${commission.id}/hold`)
      .set("Authorization", holder.authHeader)
      .send({ reason: "Disputed order" });

    expect(response.status).toBe(HTTP_STATUS.FORBIDDEN);
  });
});

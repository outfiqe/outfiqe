import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { HTTP_STATUS } from "#constants/http.constants.js";
import { prisma } from "#db/prisma.js";
import {
  AccountClosureSource,
  AccountClosureStatus,
  AccountStatus,
  CommissionStatus,
  RiderEarningStatus,
  UserRole,
  WithdrawOwnerType,
  WithdrawRequestSource,
  WithdrawRequestStatus,
} from "#generated/prisma/enums.js";
import { PLATFORM_AUDIT_ACTION } from "#modules/platform-audit/platform-audit.constants.js";
import { DEFAULT_TEST_PASSWORD } from "#test/integration/auth-fixtures.js";
import { createAdminSessionWithPlatformPermissions } from "#test/integration/auth-helpers.js";
import { closeAccountAndEndReopenWindow } from "#test/integration/erasure-fixtures.js";
import { createSignedInUser } from "#test/integration/policy-fixtures.js";
import { markRiderVisitWasted, setUpRiderVisit } from "#test/integration/rider-pay-fixtures.js";
import { testApp } from "#test/integration/test-app.js";
import {
  createOpenPolicy,
  createVerifiedBankAccount,
  grantAvailableCommission,
} from "#test/integration/withdraw-fixtures.js";

import { accountErasureWorker } from "./account-erasure.worker.js";

const { sendEmailMock } = vi.hoisted(() => ({ sendEmailMock: vi.fn() }));

vi.mock("#lib/email.utils.js", () => ({ sendEmail: sendEmailMock }));

const MINIMUM_WITHDRAWAL = 500;
const SMALL_BALANCE = 300;
const WITHDRAWABLE_BALANCE = 1_000;
const LARGE_MINIMUM_WITHDRAWAL = 1_000_000;

beforeEach(() => {
  sendEmailMock.mockReset();
  sendEmailMock.mockResolvedValue(true);
});

const requestClosure = (authHeader: string) =>
  request(testApp)
    .post("/api/account/closure-request")
    .set("Authorization", authHeader)
    .send({ password: DEFAULT_TEST_PASSWORD });

const readClosureOptions = (authHeader: string) =>
  request(testApp).get("/api/account/closure-options").set("Authorization", authHeader);

const completeClosure = (requestId: string, authHeader: string) =>
  request(testApp)
    .post(`/api/platform/account-closure-requests/${requestId}/complete`)
    .set("Authorization", authHeader)
    .send({ note: "Confirmed with the account holder" });

const createFinalPayout = (requestId: string, authHeader: string) =>
  request(testApp)
    .post(`/api/platform/account-closure-requests/${requestId}/final-payout`)
    .set("Authorization", authHeader);

const createStaffSession = () =>
  createAdminSessionWithPlatformPermissions("platform:withdraw:manage");

const createPendingClosureRequest = (userId: string) =>
  prisma.accountClosureRequest.create({
    data: {
      userId,
      source: AccountClosureSource.SELF_SERVICE,
      confirmationCode: `code-${userId}`,
    },
  });

const grantCommissionWithStatus = async (
  creatorId: string,
  amount: number,
  status: CommissionStatus,
  heldAt: Date | null = null,
) => {
  const commission = await grantAvailableCommission(creatorId, amount);
  return prisma.creatorCommission.update({
    where: { id: commission.id },
    data: { status, heldAt },
  });
};

const createOpenWithdrawRequest = async (
  creatorId: string,
  bankAccountId: string,
  amount: number,
) => {
  const policy = await createOpenPolicy(WithdrawOwnerType.CREATOR);
  return prisma.withdrawRequest.create({
    data: {
      ownerType: WithdrawOwnerType.CREATOR,
      creatorId,
      requestedById: creatorId,
      bankAccountId,
      policyId: policy.id,
      amount,
      status: WithdrawRequestStatus.PENDING,
    },
  });
};

const findAccountStatus = async (userId: string) => {
  const { accountStatus } = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
  return accountStatus;
};

describe("closing an account settles money first", () => {
  it.each([
    { label: "pending", status: CommissionStatus.PENDING, heldAt: null },
    { label: "approved", status: CommissionStatus.APPROVED, heldAt: null },
    { label: "held", status: CommissionStatus.AVAILABLE, heldAt: new Date() },
  ])("blocks self-service closure while a $label commission is not available", async (earning) => {
    const holder = await createSignedInUser();
    await grantCommissionWithStatus(holder.userId, SMALL_BALANCE, earning.status, earning.heldAt);

    const response = await requestClosure(holder.authHeader);

    expect(response.status).toBe(HTTP_STATUS.CONFLICT);
    expect(response.body.details).toEqual({ reasons: ["EARNINGS_PENDING"] });
    expect(await findAccountStatus(holder.userId)).toBe(AccountStatus.ACTIVE);
  });

  it("blocks self-service closure while a withdrawal is open", async () => {
    const holder = await createSignedInUser();
    const bankAccount = await createVerifiedBankAccount(holder.userId);
    await grantAvailableCommission(holder.userId, WITHDRAWABLE_BALANCE);
    await createOpenWithdrawRequest(holder.userId, bankAccount.id, WITHDRAWABLE_BALANCE);

    const response = await requestClosure(holder.authHeader);

    expect(response.body.details).toEqual({ reasons: ["WITHDRAWAL_IN_PROGRESS"] });
  });

  it("blocks self-service closure while the balance can be withdrawn", async () => {
    const holder = await createSignedInUser();
    await createOpenPolicy(WithdrawOwnerType.CREATOR, { minAmount: MINIMUM_WITHDRAWAL });
    await grantAvailableCommission(holder.userId, MINIMUM_WITHDRAWAL);

    const options = await readClosureOptions(holder.authHeader);
    const response = await requestClosure(holder.authHeader);

    expect(options.body.data).toMatchObject({ closureRoute: "IMMEDIATE", smallBalance: null });
    expect(response.status).toBe(HTTP_STATUS.CONFLICT);
    expect(response.body.details).toEqual({ reasons: ["BALANCE_TO_WITHDRAW"] });
    expect(await findAccountStatus(holder.userId)).toBe(AccountStatus.ACTIVE);
  });

  it("sends a balance below the withdrawal minimum to staff review", async () => {
    const holder = await createSignedInUser();
    await createOpenPolicy(WithdrawOwnerType.CREATOR, { minAmount: MINIMUM_WITHDRAWAL });
    await createVerifiedBankAccount(holder.userId);
    await grantAvailableCommission(holder.userId, SMALL_BALANCE);

    const options = await readClosureOptions(holder.authHeader);
    const response = await requestClosure(holder.authHeader);

    expect(options.body.data).toEqual({
      closureRoute: "STAFF_REVIEW",
      requiresPassword: true,
      smallBalance: { amount: SMALL_BALANCE },
    });
    expect(response.status).toBe(HTTP_STATUS.CREATED);
    expect(response.body.data).toMatchObject({ status: AccountClosureStatus.PENDING });
    expect(sendEmailMock).not.toHaveBeenCalled();
    expect(await findAccountStatus(holder.userId)).toBe(AccountStatus.ACTIVE);
  });

  it.each([
    [{}, HTTP_STATUS.BAD_REQUEST, "PASSWORD_REQUIRED"],
    [{ password: "not-the-password" }, HTTP_STATUS.FORBIDDEN, "INVALID_CURRENT_PASSWORD"],
  ])("still asks for the password on the small balance route: %o", async (body, status, code) => {
    const holder = await createSignedInUser();
    await createVerifiedBankAccount(holder.userId);
    await grantAvailableCommission(holder.userId, SMALL_BALANCE);

    const response = await request(testApp)
      .post("/api/account/closure-request")
      .set("Authorization", holder.authHeader)
      .send(body);

    expect(response.status).toBe(status);
    expect(response.body.code).toBe(code);
    expect(await prisma.accountClosureRequest.count({ where: { userId: holder.userId } })).toBe(0);
  });

  it("needs a verified bank account before a small balance goes to staff review", async () => {
    const holder = await createSignedInUser();
    await grantAvailableCommission(holder.userId, SMALL_BALANCE);

    const response = await requestClosure(holder.authHeader);

    expect(response.status).toBe(HTTP_STATUS.CONFLICT);
    expect(response.body.details).toEqual({ reasons: ["BANK_ACCOUNT_NEEDED"] });
    expect(await prisma.accountClosureRequest.count({ where: { userId: holder.userId } })).toBe(0);
  });

  it("keeps non-money blockers in force on the small balance route", async () => {
    const holder = await createSignedInUser();
    await createVerifiedBankAccount(holder.userId);
    await grantAvailableCommission(holder.userId, SMALL_BALANCE);
    await prisma.order.create({
      data: {
        userId: holder.userId,
        fullName: "Holder",
        phone: "9800000000",
        address: "Somewhere",
        city: "Kathmandu",
        paymentMethod: "COD",
        fulfilmentStatus: "SHIPPED",
        subtotal: 1,
        deliveryFee: 0,
        total: 1,
      },
    });

    const response = await requestClosure(holder.authHeader);

    expect(response.body.details).toEqual({ reasons: ["OPEN_ORDERS"] });
  });

  it("does not treat a small balance as the only money blocker when earnings are pending", async () => {
    const holder = await createSignedInUser();
    await createVerifiedBankAccount(holder.userId);
    await grantAvailableCommission(holder.userId, SMALL_BALANCE);
    await grantCommissionWithStatus(holder.userId, SMALL_BALANCE, CommissionStatus.PENDING);

    const response = await requestClosure(holder.authHeader);

    expect(response.body.details).toEqual({
      reasons: ["EARNINGS_PENDING", "BALANCE_TO_WITHDRAW"],
    });
  });

  it("blocks staff completion while money is outstanding", async () => {
    const staff = await createStaffSession();
    const holder = await createSignedInUser(UserRole.BRAND_OWNER);
    await grantAvailableCommission(holder.userId, SMALL_BALANCE);
    const closureRequest = await createPendingClosureRequest(holder.userId);

    const response = await completeClosure(closureRequest.id, staff.authHeader);

    expect(response.status).toBe(HTTP_STATUS.CONFLICT);
    expect(response.body.details).toEqual({ reasons: ["BALANCE_TO_WITHDRAW"] });
    expect(await findAccountStatus(holder.userId)).toBe(AccountStatus.ACTIVE);
  });

  it("blocks staff completion while a rider has unfinished tasks or unreleased earnings", async () => {
    const staff = await createStaffSession();
    const visit = await setUpRiderVisit({ pickupCount: 1 });
    const closureRequest = await createPendingClosureRequest(visit.rider.userId);

    const withTask = await completeClosure(closureRequest.id, staff.authHeader);
    await markRiderVisitWasted(visit.rider.authHeader, visit.taskId);
    const withPendingEarning = await completeClosure(closureRequest.id, staff.authHeader);

    expect(withTask.body.details).toEqual({ reasons: ["ACTIVE_DELIVERY_TASKS"] });
    expect(withPendingEarning.body.details).toEqual({ reasons: ["EARNINGS_PENDING"] });
  });
});

describe("POST /api/platform/account-closure-requests/:requestId/final-payout", () => {
  const setUpHolderWithSmallBalance = async () => {
    await createOpenPolicy(WithdrawOwnerType.CREATOR, { minAmount: MINIMUM_WITHDRAWAL });
    const holder = await createSignedInUser();
    const bankAccount = await createVerifiedBankAccount(holder.userId);
    await grantAvailableCommission(holder.userId, SMALL_BALANCE);
    const closureRequest = await createPendingClosureRequest(holder.userId);
    return { holder, bankAccount, closureRequest };
  };

  const countFinalPayouts = (userId: string) =>
    prisma.withdrawRequest.count({
      where: { creatorId: userId, source: WithdrawRequestSource.ACCOUNT_CLOSURE },
    });

  it("creates one payout for the full balance below the minimum and audits it", async () => {
    const staff = await createStaffSession();
    const { holder, bankAccount, closureRequest } = await setUpHolderWithSmallBalance();

    const response = await createFinalPayout(closureRequest.id, staff.authHeader);

    expect(response.status).toBe(HTTP_STATUS.CREATED);
    expect(response.body.data).toMatchObject({
      amount: SMALL_BALANCE,
      source: WithdrawRequestSource.ACCOUNT_CLOSURE,
      status: WithdrawRequestStatus.PENDING,
    });
    const stored = await prisma.withdrawRequest.findUniqueOrThrow({
      where: { id: response.body.data.id },
    });
    expect(stored).toMatchObject({
      creatorId: holder.userId,
      bankAccountId: bankAccount.id,
      requiresSecondSignOff: false,
    });
    const audit = await prisma.platformAuditLog.findFirst({
      where: {
        targetId: closureRequest.id,
        action: PLATFORM_AUDIT_ACTION.ACCOUNT_CLOSURE_FINAL_PAYOUT_CREATED,
      },
    });
    expect(audit?.actorUserId).toBe(staff.userId);
  });

  it("pays into the default verified bank account", async () => {
    const staff = await createStaffSession();
    const { holder, bankAccount, closureRequest } = await setUpHolderWithSmallBalance();
    const newerAccount = await createVerifiedBankAccount(holder.userId);
    await prisma.bankAccount.update({ where: { id: newerAccount.id }, data: { isDefault: false } });

    const response = await createFinalPayout(closureRequest.id, staff.authHeader);

    const stored = await prisma.withdrawRequest.findUniqueOrThrow({
      where: { id: response.body.data.id },
    });
    expect(stored.bankAccountId).toBe(bankAccount.id);
  });

  it("creates only one payout when it is requested twice", async () => {
    const staff = await createStaffSession();
    const { holder, closureRequest } = await setUpHolderWithSmallBalance();

    const first = await createFinalPayout(closureRequest.id, staff.authHeader);
    const repeated = await createFinalPayout(closureRequest.id, staff.authHeader);

    expect(first.status).toBe(HTTP_STATUS.CREATED);
    expect(repeated.status).toBe(HTTP_STATUS.CONFLICT);
    expect(repeated.body.code).toBe("FINAL_PAYOUT_WITHDRAWAL_OPEN");
    expect(await countFinalPayouts(holder.userId)).toBe(1);
  });

  it("creates only one payout when two staff members press at the same moment", async () => {
    const staff = await createStaffSession();
    const { holder, closureRequest } = await setUpHolderWithSmallBalance();

    const responses = await Promise.all([
      createFinalPayout(closureRequest.id, staff.authHeader),
      createFinalPayout(closureRequest.id, staff.authHeader),
    ]);

    expect(responses.map(({ status }) => status).sort()).toEqual([
      HTTP_STATUS.CREATED,
      HTTP_STATUS.CONFLICT,
    ]);
    expect(await countFinalPayouts(holder.userId)).toBe(1);
  });

  it.each([AccountClosureStatus.CANCELLED, AccountClosureStatus.COMPLETED])(
    "refuses a request that is %s",
    async (status) => {
      const staff = await createStaffSession();
      const { holder, closureRequest } = await setUpHolderWithSmallBalance();
      await prisma.accountClosureRequest.update({
        where: { id: closureRequest.id },
        data: { status },
      });

      const response = await createFinalPayout(closureRequest.id, staff.authHeader);

      expect(response.status).toBe(HTTP_STATUS.CONFLICT);
      expect(response.body.code).toBe("CLOSURE_REQUEST_ALREADY_RESOLVED");
      expect(await countFinalPayouts(holder.userId)).toBe(0);
    },
  );

  it("refuses an unknown request", async () => {
    const staff = await createStaffSession();

    const response = await createFinalPayout(
      "00000000-0000-4000-8000-000000000000",
      staff.authHeader,
    );

    expect(response.status).toBe(HTTP_STATUS.NOT_FOUND);
    expect(response.body.code).toBe("CLOSURE_REQUEST_NOT_FOUND");
  });

  it("refuses while earnings are not available yet", async () => {
    const staff = await createStaffSession();
    const { holder, closureRequest } = await setUpHolderWithSmallBalance();
    await grantCommissionWithStatus(holder.userId, SMALL_BALANCE, CommissionStatus.APPROVED);

    const response = await createFinalPayout(closureRequest.id, staff.authHeader);

    expect(response.body.code).toBe("FINAL_PAYOUT_EARNINGS_PENDING");
    expect(await countFinalPayouts(holder.userId)).toBe(0);
  });

  it("refuses while the person has a withdrawal open", async () => {
    const staff = await createStaffSession();
    const { holder, bankAccount, closureRequest } = await setUpHolderWithSmallBalance();
    await createOpenWithdrawRequest(holder.userId, bankAccount.id, SMALL_BALANCE);

    const response = await createFinalPayout(closureRequest.id, staff.authHeader);

    expect(response.body.code).toBe("FINAL_PAYOUT_WITHDRAWAL_OPEN");
  });

  it("refuses when there is no balance", async () => {
    const staff = await createStaffSession();
    const holder = await createSignedInUser();
    await createVerifiedBankAccount(holder.userId);
    const closureRequest = await createPendingClosureRequest(holder.userId);

    const response = await createFinalPayout(closureRequest.id, staff.authHeader);

    expect(response.status).toBe(HTTP_STATUS.CONFLICT);
    expect(response.body.code).toBe("FINAL_PAYOUT_NO_BALANCE");
  });

  it("refuses when there is no verified bank account", async () => {
    const staff = await createStaffSession();
    const holder = await createSignedInUser();
    await grantAvailableCommission(holder.userId, SMALL_BALANCE);
    const closureRequest = await createPendingClosureRequest(holder.userId);

    const response = await createFinalPayout(closureRequest.id, staff.authHeader);

    expect(response.status).toBe(HTTP_STATUS.CONFLICT);
    expect(response.body.code).toBe("FINAL_PAYOUT_NO_BANK_ACCOUNT");
  });

  it.each([AccountStatus.SUSPENDED, AccountStatus.BANNED])(
    "refuses while the account is %s",
    async (accountStatus) => {
      const staff = await createStaffSession();
      const { holder, closureRequest } = await setUpHolderWithSmallBalance();
      await prisma.user.update({ where: { id: holder.userId }, data: { accountStatus } });

      const response = await createFinalPayout(closureRequest.id, staff.authHeader);

      expect(response.status).toBe(HTTP_STATUS.CONFLICT);
      expect(response.body.code).toBe("FINAL_PAYOUT_ACCOUNT_RESTRICTED");
      expect(await countFinalPayouts(holder.userId)).toBe(0);
    },
  );

  it("refuses a balance at or above the withdrawal minimum, which the person withdraws themselves", async () => {
    const staff = await createStaffSession();
    await createOpenPolicy(WithdrawOwnerType.CREATOR, { minAmount: MINIMUM_WITHDRAWAL });
    const holder = await createSignedInUser();
    await createVerifiedBankAccount(holder.userId);
    await grantAvailableCommission(holder.userId, MINIMUM_WITHDRAWAL);
    const closureRequest = await createPendingClosureRequest(holder.userId);

    const response = await createFinalPayout(closureRequest.id, staff.authHeader);

    expect(response.status).toBe(HTTP_STATUS.CONFLICT);
    expect(response.body.code).toBe("FINAL_PAYOUT_BALANCE_WITHDRAWABLE");
    expect(await countFinalPayouts(holder.userId)).toBe(0);
  });

  it("shows the balance and the open payout in the closure queue", async () => {
    const staff = await createStaffSession();
    const { holder, closureRequest } = await setUpHolderWithSmallBalance();
    const listPending = async () => {
      const response = await request(testApp)
        .get("/api/platform/account-closure-requests?status=PENDING")
        .set("Authorization", staff.authHeader);
      return response.body.data.requests.find(({ id }: { id: string }) => id === closureRequest.id);
    };

    const before = await listPending();
    await createFinalPayout(closureRequest.id, staff.authHeader);
    const after = await listPending();

    expect(before).toMatchObject({ balanceOwed: SMALL_BALANCE, hasOpenFinalPayout: false });
    expect(after).toMatchObject({ balanceOwed: 0, hasOpenFinalPayout: true });
    expect(await countFinalPayouts(holder.userId)).toBe(1);
  });

  it("lets staff complete the closure once finance has paid the final payout", async () => {
    const staff = await createStaffSession();
    const { holder, closureRequest } = await setUpHolderWithSmallBalance();
    const payout = await createFinalPayout(closureRequest.id, staff.authHeader);
    const payoutPath = `/api/withdraw/admin/requests/${payout.body.data.id}`;

    const blockedWhileOpen = await completeClosure(closureRequest.id, staff.authHeader);
    await request(testApp)
      .patch(`${payoutPath}/approve`)
      .set("Authorization", staff.authHeader)
      .send({ identityCrossCheckConfirmed: true });
    await request(testApp)
      .patch(`${payoutPath}/mark-paid`)
      .set("Authorization", staff.authHeader)
      .send({ referenceNote: "TXN-FINAL" });
    const completed = await completeClosure(closureRequest.id, staff.authHeader);

    expect(blockedWhileOpen.body.details).toEqual({ reasons: ["WITHDRAWAL_IN_PROGRESS"] });
    expect(completed.status).toBe(HTTP_STATUS.OK);
    expect(await findAccountStatus(holder.userId)).toBe(AccountStatus.CLOSURE_REQUESTED);
  });

  it("pays a contractor rider's released earnings through the same endpoint", async () => {
    const staff = await createStaffSession();
    await createOpenPolicy(WithdrawOwnerType.CREATOR, { minAmount: LARGE_MINIMUM_WITHDRAWAL });
    const visit = await setUpRiderVisit({ pickupCount: 1 });
    await markRiderVisitWasted(visit.rider.authHeader, visit.taskId);
    const earning = await prisma.riderEarning.findFirstOrThrow({
      where: { riderTaskId: visit.taskId },
    });
    await prisma.riderEarning.update({
      where: { id: earning.id },
      data: { status: RiderEarningStatus.AVAILABLE, availableAt: new Date() },
    });
    await createVerifiedBankAccount(visit.rider.userId);
    const closureRequest = await createPendingClosureRequest(visit.rider.userId);

    const response = await createFinalPayout(closureRequest.id, staff.authHeader);

    expect(response.status).toBe(HTTP_STATUS.CREATED);
    expect(response.body.data).toMatchObject({
      amount: earning.amount,
      source: WithdrawRequestSource.ACCOUNT_CLOSURE,
    });
  });
});

describe("money left after a closure was completed", () => {
  const LEFTOVER_COMMISSION = 300;

  const setUpClosedAccountWithLeftoverCommission = async () => {
    await createOpenPolicy(WithdrawOwnerType.CREATOR, { minAmount: MINIMUM_WITHDRAWAL });
    const holder = await createSignedInUser();
    await createVerifiedBankAccount(holder.userId);
    await closeAccountAndEndReopenWindow(holder.userId, holder.authHeader);
    await grantAvailableCommission(holder.userId, LEFTOVER_COMMISSION);
    return holder;
  };

  const findCompletedRequestForList = async (authHeader: string, userId: string) => {
    const response = await request(testApp)
      .get("/api/platform/account-closure-requests?status=COMPLETED")
      .set("Authorization", authHeader);
    return response.body.data.requests.find(
      ({ user }: { user: { id: string } }) => user.id === userId,
    );
  };

  it("shows the leftover in the admin list, lets staff pay it out, and holds erasure until it is paid", async () => {
    const staff = await createStaffSession();
    const holder = await setUpClosedAccountWithLeftoverCommission();
    const { id: requestId } = await prisma.accountClosureRequest.findFirstOrThrow({
      where: { userId: holder.userId },
    });

    const listedBefore = await findCompletedRequestForList(staff.authHeader, holder.userId);
    await accountErasureWorker.runSweep();
    const statusWhileOwed = await findAccountStatus(holder.userId);

    const payout = await createFinalPayout(requestId, staff.authHeader);
    const listedAfter = await findCompletedRequestForList(staff.authHeader, holder.userId);
    await accountErasureWorker.runSweep();
    const statusWhileOpen = await findAccountStatus(holder.userId);

    const payoutPath = `/api/withdraw/admin/requests/${payout.body.data.id}`;
    await request(testApp)
      .patch(`${payoutPath}/approve`)
      .set("Authorization", staff.authHeader)
      .send({ identityCrossCheckConfirmed: true });
    await request(testApp)
      .patch(`${payoutPath}/mark-paid`)
      .set("Authorization", staff.authHeader)
      .send({ referenceNote: "TXN-LEFTOVER" });
    await accountErasureWorker.runSweep();

    expect(listedBefore).toMatchObject({
      balanceOwed: LEFTOVER_COMMISSION,
      hasOpenFinalPayout: false,
    });
    expect(statusWhileOwed).toBe(AccountStatus.CLOSURE_REQUESTED);
    expect(payout.status).toBe(HTTP_STATUS.CREATED);
    expect(payout.body.data).toMatchObject({
      amount: LEFTOVER_COMMISSION,
      source: WithdrawRequestSource.ACCOUNT_CLOSURE,
    });
    expect(listedAfter).toMatchObject({ balanceOwed: 0, hasOpenFinalPayout: true });
    expect(statusWhileOpen).toBe(AccountStatus.CLOSURE_REQUESTED);
    expect(await findAccountStatus(holder.userId)).toBe(AccountStatus.ERASURE_PENDING);
  });

  it("refuses a payout once the account is erased", async () => {
    const staff = await createStaffSession();
    const holder = await setUpClosedAccountWithLeftoverCommission();
    const { id: requestId } = await prisma.accountClosureRequest.findFirstOrThrow({
      where: { userId: holder.userId },
    });
    await prisma.user.update({
      where: { id: holder.userId },
      data: { accountStatus: AccountStatus.ERASED },
    });

    const response = await createFinalPayout(requestId, staff.authHeader);

    expect(response.body.code).toBe("CLOSURE_REQUEST_ALREADY_RESOLVED");
  });
});

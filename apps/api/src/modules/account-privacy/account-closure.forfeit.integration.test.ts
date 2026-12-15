import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { HTTP_STATUS } from "#constants/http.constants.js";
import { prisma } from "#db/prisma.js";
import {
  AccountClosureStatus,
  AccountStatus,
  CommissionStatus,
  WithdrawOwnerType,
  WithdrawRequestStatus,
} from "#generated/prisma/enums.js";
import { seedClosureCode, TEST_CLOSURE_CODE } from "#test/integration/closure-code-fixtures.js";
import { createSignedInUser } from "#test/integration/policy-fixtures.js";
import { testApp } from "#test/integration/test-app.js";
import {
  createOpenPolicy,
  createVerifiedBankAccount,
  grantAvailableCommission,
} from "#test/integration/withdraw-fixtures.js";

import { CLOSURE_FORFEIT_VOID_REASON } from "./account-privacy.constants.js";

const { sendEmailMock } = vi.hoisted(() => ({ sendEmailMock: vi.fn() }));

vi.mock("#lib/email.utils.js", () => ({ sendEmail: sendEmailMock }));

const MINIMUM_WITHDRAWAL = 500;
const SMALL_BALANCE = 300;
const PARTLY_FORFEITABLE_COMMISSION = 200;
const PAID_OUT_AMOUNT = 100;
const CLAIMED_AMOUNT = 200;

beforeEach(() => {
  sendEmailMock.mockReset();
  sendEmailMock.mockResolvedValue(true);
});

const submitClosure = async (
  { userId, authHeader }: { userId: string; authHeader: string },
  body: { forfeitSmallBalance?: boolean },
) => {
  await seedClosureCode(userId);
  return request(testApp)
    .post("/api/account/closure-request")
    .set("Authorization", authHeader)
    .send({ code: TEST_CLOSURE_CODE, ...body });
};

const findAccountStatus = async (userId: string) => {
  const { accountStatus } = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
  return accountStatus;
};

describe("giving up a balance below the withdrawal minimum", () => {
  it("closes the account at once, voids the balance and records the consent", async () => {
    await createOpenPolicy(WithdrawOwnerType.CREATOR, { minAmount: MINIMUM_WITHDRAWAL });
    const holder = await createSignedInUser();
    const commission = await grantAvailableCommission(holder.userId, SMALL_BALANCE);

    const options = await request(testApp)
      .get("/api/account/closure-options")
      .set("Authorization", holder.authHeader);
    const response = await submitClosure(holder, { forfeitSmallBalance: true });

    expect(options.body.data.smallBalance).toEqual({
      amount: SMALL_BALANCE,
      minimumWithdrawal: MINIMUM_WITHDRAWAL,
      canForfeit: true,
    });
    expect(response.status).toBe(HTTP_STATUS.CREATED);
    expect(response.body.data).toMatchObject({ status: AccountClosureStatus.COMPLETED });
    expect(await findAccountStatus(holder.userId)).toBe(AccountStatus.CLOSURE_REQUESTED);
    expect(
      await prisma.creatorCommission.findUniqueOrThrow({ where: { id: commission.id } }),
    ).toMatchObject({
      status: CommissionStatus.VOIDED,
      voidedReason: CLOSURE_FORFEIT_VOID_REASON,
    });
    const closure = await prisma.accountClosureRequest.findUniqueOrThrow({
      where: { id: response.body.data.id },
    });
    expect(closure).toMatchObject({
      userId: holder.userId,
      forfeitedBalanceAmount: SMALL_BALANCE,
    });
    expect(closure.balanceForfeitedAt).toEqual(closure.resolvedAt);
  });

  it("closes without a verified bank account, since nothing will be paid out", async () => {
    await createOpenPolicy(WithdrawOwnerType.CREATOR, { minAmount: MINIMUM_WITHDRAWAL });
    const holder = await createSignedInUser();
    await grantAvailableCommission(holder.userId, SMALL_BALANCE);

    const response = await submitClosure(holder, { forfeitSmallBalance: true });

    expect(response.status).toBe(HTTP_STATUS.CREATED);
  });

  it("still files a staff-reviewed request when the holder does not opt in", async () => {
    await createOpenPolicy(WithdrawOwnerType.CREATOR, { minAmount: MINIMUM_WITHDRAWAL });
    const holder = await createSignedInUser();
    await createVerifiedBankAccount(holder.userId);
    const commission = await grantAvailableCommission(holder.userId, SMALL_BALANCE);

    const response = await submitClosure(holder, {});

    expect(response.body.data).toMatchObject({ status: AccountClosureStatus.PENDING });
    expect(
      await prisma.creatorCommission.findUniqueOrThrow({ where: { id: commission.id } }),
    ).toMatchObject({ status: CommissionStatus.AVAILABLE });
    expect(await findAccountStatus(holder.userId)).toBe(AccountStatus.ACTIVE);
  });

  it("refuses when the balance is large enough to withdraw", async () => {
    await createOpenPolicy(WithdrawOwnerType.CREATOR, { minAmount: MINIMUM_WITHDRAWAL });
    const holder = await createSignedInUser();
    const commission = await grantAvailableCommission(holder.userId, MINIMUM_WITHDRAWAL);

    const response = await submitClosure(holder, { forfeitSmallBalance: true });

    expect(response.status).toBe(HTTP_STATUS.CONFLICT);
    expect(await findAccountStatus(holder.userId)).toBe(AccountStatus.ACTIVE);
    expect(
      await prisma.creatorCommission.findUniqueOrThrow({ where: { id: commission.id } }),
    ).toMatchObject({ status: CommissionStatus.AVAILABLE });
  });

  it("refuses when there is no balance to give up", async () => {
    const holder = await createSignedInUser();

    const response = await submitClosure(holder, { forfeitSmallBalance: true });

    expect(response.status).toBe(HTTP_STATUS.CONFLICT);
    expect(response.body.code).toBe("SMALL_BALANCE_NOT_FORFEITABLE");
    expect(await findAccountStatus(holder.userId)).toBe(AccountStatus.ACTIVE);
  });

  it("refuses while another earning is still settling", async () => {
    await createOpenPolicy(WithdrawOwnerType.CREATOR, { minAmount: MINIMUM_WITHDRAWAL });
    const holder = await createSignedInUser();
    const availableCommission = await grantAvailableCommission(holder.userId, SMALL_BALANCE);
    const settlingCommission = await grantAvailableCommission(holder.userId, SMALL_BALANCE);
    await prisma.creatorCommission.update({
      where: { id: settlingCommission.id },
      data: { status: CommissionStatus.PENDING },
    });

    const response = await submitClosure(holder, { forfeitSmallBalance: true });

    expect(response.status).toBe(HTTP_STATUS.CONFLICT);
    expect(response.body.details).toEqual({
      reasons: ["EARNINGS_PENDING", "BALANCE_TO_WITHDRAW"],
    });
    expect(
      await prisma.creatorCommission.findUniqueOrThrow({ where: { id: availableCommission.id } }),
    ).toMatchObject({ status: CommissionStatus.AVAILABLE });
  });

  it("refuses when part of the balance is not a commission that can be voided", async () => {
    const holder = await createSignedInUser();
    const bankAccount = await createVerifiedBankAccount(holder.userId);
    const policy = await createOpenPolicy(WithdrawOwnerType.CREATOR, {
      minAmount: MINIMUM_WITHDRAWAL,
    });
    await grantAvailableCommission(holder.userId, PARTLY_FORFEITABLE_COMMISSION);
    await prisma.withdrawRequest.create({
      data: {
        ownerType: WithdrawOwnerType.CREATOR,
        creatorId: holder.userId,
        requestedById: holder.userId,
        bankAccountId: bankAccount.id,
        policyId: policy.id,
        amount: PAID_OUT_AMOUNT,
        claimedAmount: CLAIMED_AMOUNT,
        status: WithdrawRequestStatus.PAID,
      },
    });

    const options = await request(testApp)
      .get("/api/account/closure-options")
      .set("Authorization", holder.authHeader);
    const response = await submitClosure(holder, { forfeitSmallBalance: true });

    expect(options.body.data.smallBalance).toMatchObject({ canForfeit: false });
    expect(response.status).toBe(HTTP_STATUS.CONFLICT);
    expect(response.body.code).toBe("SMALL_BALANCE_NOT_FORFEITABLE");
    expect(await findAccountStatus(holder.userId)).toBe(AccountStatus.ACTIVE);
  });
});

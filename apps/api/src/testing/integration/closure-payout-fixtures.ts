import { randomUUID } from "node:crypto";

import request from "supertest";
import type { vi } from "vitest";
import { expect } from "vitest";

import { HTTP_STATUS } from "#constants/http.constants.js";
import { prisma } from "#db/prisma.js";
import { BankType, WithdrawRequestSource } from "#generated/prisma/enums.js";
import { accountClosurePayoutService } from "#modules/account-privacy/account-closure.payout.js";

import { DEFAULT_TEST_PASSWORD } from "./auth-fixtures.js";
import { createAdminSession, grantPlatformPermissions } from "./auth-helpers.js";
import { endReopenWindow } from "./erasure-fixtures.js";
import { createSignedInUser } from "./policy-fixtures.js";
import { testApp } from "./test-app.js";
import { createVerifiedBankAccount, grantAvailableCommission } from "./withdraw-fixtures.js";

export const PAYOUT_AMOUNT = 250;
export const EMAILED_TOKEN_PATTERN = /closure-payout-details\?token=([\w-]+)/;

export const buildBankDetails = (bankId: string) => ({
  bankId,
  accountName: "Asha Gurung",
  accountNumber: "0123456789012",
  confirmAccountNumber: "0123456789012",
  branchName: "Thamel",
});

export const createActiveBank = () =>
  prisma.nepalBank.create({
    data: {
      name: `Bank ${randomUUID().slice(0, 6)}`,
      code: randomUUID().slice(0, 8).toUpperCase(),
      type: BankType.COMMERCIAL,
      isActive: true,
    },
  });

export const createWithdrawalsAdmin = async () => {
  const admin = await createAdminSession();
  await grantPlatformPermissions(admin.userId, "platform:withdraw:manage");
  return admin;
};

export const createComplianceAdmin = async () => {
  const admin = await createAdminSession();
  await grantPlatformPermissions(admin.userId, "platform:compliance:manage");
  return admin;
};

export const readEmailedTokens = (sendEmailMock: ReturnType<typeof vi.fn>): string[] =>
  sendEmailMock.mock.calls.flatMap(([{ body }]) => EMAILED_TOKEN_PATTERN.exec(body)?.[1] ?? []);

export const closeOwedAccountPastReopenWindow = async () => {
  const holder = await createSignedInUser();
  const bankAccount = await createVerifiedBankAccount(holder.userId);
  await grantAvailableCommission(holder.userId, PAYOUT_AMOUNT);
  const closed = await request(testApp)
    .post("/api/account/closure-request")
    .set("Authorization", holder.authHeader)
    .send({ password: DEFAULT_TEST_PASSWORD, payoutBankAccountId: bankAccount.id });
  expect(closed.status).toBe(HTTP_STATUS.CREATED);
  await endReopenWindow(holder.userId);
  return { holder, bankAccount };
};

export const createClosurePayout = async (holderUserId: string) => {
  await accountClosurePayoutService.createDuePayouts();
  return prisma.withdrawRequest.findFirstOrThrow({
    where: { creatorId: holderUserId, source: WithdrawRequestSource.ACCOUNT_CLOSURE },
  });
};

export const closeOwedAccountWithPayout = async () => {
  const { holder, bankAccount } = await closeOwedAccountPastReopenWindow();
  const payout = await createClosurePayout(holder.userId);
  return { holder, bankAccount, payout };
};

export const rejectClosurePayout = async (withdrawRequestId: string) => {
  const admin = await createWithdrawalsAdmin();
  const rejected = await request(testApp)
    .patch(`/api/withdraw/admin/requests/${withdrawRequestId}/reject`)
    .set("Authorization", admin.authHeader)
    .send({ reason: "Bank details do not match" });
  expect(rejected.status).toBe(HTTP_STATUS.OK);
  return admin;
};

export const findClosure = (userId: string) =>
  prisma.accountClosureRequest.findFirstOrThrow({ where: { userId } });

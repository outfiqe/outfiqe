import { describe, expect, it } from "vitest";

import { prisma } from "#db/prisma.js";
import {
  AccountStatus,
  CommissionStatus,
  WithdrawOwnerType,
  WithdrawRequestStatus,
} from "#generated/prisma/enums.js";
import { createSignedInUser } from "#test/integration/policy-fixtures.js";
import {
  createOpenPolicy,
  createVerifiedBankAccount,
  grantAvailableCommission,
} from "#test/integration/withdraw-fixtures.js";

import { CREATOR_ACCOUNT_CLOSED_LATE_VOID_REASON } from "./commission.constants.js";
import { runCommissionLifecycleSweep } from "./commission.lifecycle.js";

const COMMISSION_AMOUNT = 300;

const findCommission = (id: string) =>
  prisma.creatorCommission.findUniqueOrThrow({
    where: { id },
    select: { status: true, voidedReason: true },
  });

describe("runCommissionLifecycleSweep for closed creator accounts", () => {
  it.each([
    { accountStatus: AccountStatus.CLOSURE_REQUESTED, rowStatus: CommissionStatus.PENDING },
    { accountStatus: AccountStatus.ERASURE_PENDING, rowStatus: CommissionStatus.APPROVED },
    { accountStatus: AccountStatus.ERASED, rowStatus: CommissionStatus.AVAILABLE },
  ])(
    "voids a $rowStatus commission when the account is $accountStatus",
    async ({ accountStatus, rowStatus }) => {
      const { userId } = await createSignedInUser();
      const { id } = await grantAvailableCommission(userId, COMMISSION_AMOUNT);
      await prisma.creatorCommission.update({ where: { id }, data: { status: rowStatus } });
      await prisma.user.update({ where: { id: userId }, data: { accountStatus } });

      const { voided } = await runCommissionLifecycleSweep();

      expect(voided).toBeGreaterThanOrEqual(1);
      expect(await findCommission(id)).toEqual({
        status: CommissionStatus.VOIDED,
        voidedReason: CREATOR_ACCOUNT_CLOSED_LATE_VOID_REASON,
      });
    },
  );

  it("leaves an active creator's commission alone", async () => {
    const { userId } = await createSignedInUser();
    const { id } = await grantAvailableCommission(userId, COMMISSION_AMOUNT);

    await runCommissionLifecycleSweep();

    expect((await findCommission(id)).status).toBe(CommissionStatus.AVAILABLE);
  });

  it("leaves a paid commission of a closed creator alone", async () => {
    const { userId } = await createSignedInUser();
    const { id } = await grantAvailableCommission(userId, COMMISSION_AMOUNT);
    await prisma.creatorCommission.update({
      where: { id },
      data: { status: CommissionStatus.PAID, paidAt: new Date() },
    });
    await prisma.user.update({
      where: { id: userId },
      data: { accountStatus: AccountStatus.CLOSURE_REQUESTED },
    });

    await runCommissionLifecycleSweep();

    expect((await findCommission(id)).status).toBe(CommissionStatus.PAID);
  });

  it("leaves a brand's build commission alone", async () => {
    const { userId } = await createSignedInUser();
    const { id, orderItemId } = await grantAvailableCommission(userId, COMMISSION_AMOUNT);
    const { product } = await prisma.orderItem.findUniqueOrThrow({
      where: { id: orderItemId },
      select: { product: { select: { brandId: true } } },
    });
    await prisma.creatorCommission.update({
      where: { id },
      data: { creatorId: null, recipientBrandId: product.brandId },
    });
    await prisma.user.update({
      where: { id: userId },
      data: { accountStatus: AccountStatus.CLOSURE_REQUESTED },
    });

    await runCommissionLifecycleSweep();

    expect((await findCommission(id)).status).toBe(CommissionStatus.AVAILABLE);
  });

  it("keeps a closed creator's commission while a withdrawal request is open", async () => {
    const { userId } = await createSignedInUser();
    const { id } = await grantAvailableCommission(userId, COMMISSION_AMOUNT);
    const bankAccount = await createVerifiedBankAccount(userId);
    const policy = await createOpenPolicy(WithdrawOwnerType.CREATOR);
    await prisma.withdrawRequest.create({
      data: {
        ownerType: WithdrawOwnerType.CREATOR,
        creatorId: userId,
        requestedById: userId,
        bankAccountId: bankAccount.id,
        policyId: policy.id,
        amount: COMMISSION_AMOUNT,
        status: WithdrawRequestStatus.PENDING,
      },
    });
    await prisma.user.update({
      where: { id: userId },
      data: { accountStatus: AccountStatus.CLOSURE_REQUESTED },
    });

    await runCommissionLifecycleSweep();

    expect((await findCommission(id)).status).toBe(CommissionStatus.AVAILABLE);
  });
});

import { randomUUID } from "node:crypto";

import { describe, expect, it } from "vitest";

import { prisma } from "#db/prisma.js";
import {
  AccountClosureSource,
  AccountClosureStatus,
  AccountStatus,
  CommissionSource,
  CommissionStatus,
  PaymentMethod,
} from "#generated/prisma/enums.js";
import { brandPayoutRepository } from "#modules/brand-payouts/brand-payout.repository.js";
import {
  CLOSURE_REVIEW_HOLD_REASON,
  CREATOR_ACCOUNT_CLOSED_VOID_REASON,
} from "#modules/commissions/commission.constants.js";
import { createAdminSession } from "#test/integration/auth-helpers.js";
import {
  createApprovedProduct,
  createCreator,
  createLook,
} from "#test/integration/creator-look-fixtures.js";
import { createActiveCommissionRule } from "#test/integration/order-fixtures.js";
import { grantAvailableCommission } from "#test/integration/withdraw-fixtures.js";

import { recordItemPayoutsAndCommissions } from "./checkout.settlement.js";

const COMMISSION_AMOUNT = 75;

const settleShares = async (creatorIds: string[]) => {
  const { userId: adminId } = await createAdminSession();
  await createActiveCommissionRule(adminId);
  const commissionRule = await brandPayoutRepository.findActiveRuleWithTiers();
  if (!commissionRule) throw new Error("commission rule was not created");

  const orderItemHolder = await createCreator("Order Item Holder", "order-item-holder");
  const { orderItemId } = await grantAvailableCommission(orderItemHolder.id, COMMISSION_AMOUNT);
  const tier = await prisma.commissionTier.create({
    data: { minPrice: 0, maxPrice: null, amount: COMMISSION_AMOUNT },
  });
  const sourceCreator = await createCreator("Source Creator", "source-creator");
  const look = await createLook(sourceCreator.id, "Settlement look");
  const product = await createApprovedProduct("Settlement product");
  const tagClick = await prisma.creatorLookTagClick.create({
    data: { creatorLookId: look.id, productId: product.id, sessionId: randomUUID() },
  });

  const createdCommissions = await prisma.$transaction((tx) =>
    recordItemPayoutsAndCommissions(tx, {
      orderItems: [{ id: orderItemId }],
      pricedLines: [],
      paymentMethod: PaymentMethod.COD,
      settlementTerms: { commissionRule, gatewayFeeRate: null, exemptBrandIds: new Set() },
      lineAttributions: {
        attributions: [
          {
            source: CommissionSource.TAG_CLICK,
            creatorId: sourceCreator.id,
            clickId: tagClick.id,
            referenceId: look.id,
            clickedAt: new Date(),
          },
        ],
        tiers: [tier],
        commissionSharesByLine: [
          creatorIds.map((creatorId) => ({ creatorId, amount: COMMISSION_AMOUNT })),
        ],
      },
    }),
  );
  return { orderItemId, createdCommissions };
};

describe("settling commissions for creators whose account has closed", () => {
  it.each([AccountStatus.CLOSURE_REQUESTED, AccountStatus.ERASURE_PENDING, AccountStatus.ERASED])(
    "voids the commission of a %s creator and tells nobody about it",
    async (accountStatus) => {
      const activeCreator = await createCreator("Active Creator", "active-creator");
      const closedCreator = await createCreator("Closed Creator", "closed-creator");
      await prisma.user.update({ where: { id: closedCreator.id }, data: { accountStatus } });

      const { orderItemId, createdCommissions } = await settleShares([
        activeCreator.id,
        closedCreator.id,
      ]);

      expect(createdCommissions).toEqual([
        { creatorId: activeCreator.id, orderItemId, amount: COMMISSION_AMOUNT },
      ]);
      const activeCommission = await prisma.creatorCommission.findFirstOrThrow({
        where: { orderItemId, creatorId: activeCreator.id },
      });
      const closedCommission = await prisma.creatorCommission.findFirstOrThrow({
        where: { orderItemId, creatorId: closedCreator.id },
      });
      expect(activeCommission).toMatchObject({
        status: CommissionStatus.PENDING,
        voidedReason: null,
      });
      expect(closedCommission).toMatchObject({
        status: CommissionStatus.VOIDED,
        voidedReason: CREATOR_ACCOUNT_CLOSED_VOID_REASON,
        amount: COMMISSION_AMOUNT,
      });
    },
  );

  it("keeps the commission of a suspended creator", async () => {
    const suspendedCreator = await createCreator("Suspended Creator", "suspended-creator");
    await prisma.user.update({
      where: { id: suspendedCreator.id },
      data: { accountStatus: AccountStatus.SUSPENDED },
    });

    const { orderItemId } = await settleShares([suspendedCreator.id]);

    const commission = await prisma.creatorCommission.findFirstOrThrow({
      where: { orderItemId, creatorId: suspendedCreator.id },
    });
    expect(commission).toMatchObject({ status: CommissionStatus.PENDING, voidedReason: null });
  });
});

describe("settling commissions for creators with a closure request waiting for review", () => {
  it("creates their commission held for that request and leaves other creators' commissions free", async () => {
    const reviewedCreator = await createCreator("Reviewed Creator", "reviewed-creator");
    const otherCreator = await createCreator("Other Creator", "other-creator");
    const closureRequest = await prisma.accountClosureRequest.create({
      data: {
        userId: reviewedCreator.id,
        source: AccountClosureSource.SELF_SERVICE,
        confirmationCode: "pending-closure",
      },
    });

    const { orderItemId } = await settleShares([reviewedCreator.id, otherCreator.id]);

    const heldCommission = await prisma.creatorCommission.findFirstOrThrow({
      where: { orderItemId, creatorId: reviewedCreator.id },
    });
    const freeCommission = await prisma.creatorCommission.findFirstOrThrow({
      where: { orderItemId, creatorId: otherCreator.id },
    });
    expect(heldCommission).toMatchObject({
      status: CommissionStatus.PENDING,
      heldReason: CLOSURE_REVIEW_HOLD_REASON,
      heldForClosureRequestId: closureRequest.id,
    });
    expect(heldCommission.heldAt).not.toBeNull();
    expect(freeCommission).toMatchObject({
      heldAt: null,
      heldReason: null,
      heldForClosureRequestId: null,
    });
  });

  it("does not hold the commission once the request is no longer waiting", async () => {
    const creator = await createCreator("Declined Creator", "declined-creator");
    await prisma.accountClosureRequest.create({
      data: {
        userId: creator.id,
        source: AccountClosureSource.SELF_SERVICE,
        confirmationCode: "declined-closure",
        status: AccountClosureStatus.CANCELLED,
      },
    });

    const { orderItemId } = await settleShares([creator.id]);

    const commission = await prisma.creatorCommission.findFirstOrThrow({
      where: { orderItemId, creatorId: creator.id },
    });
    expect(commission).toMatchObject({ heldAt: null, heldForClosureRequestId: null });
  });
});

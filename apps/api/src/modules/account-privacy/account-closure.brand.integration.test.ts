import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { HTTP_STATUS } from "#constants/http.constants.js";
import { prisma } from "#db/prisma.js";
import {
  AccountClosureSource,
  AccountStatus,
  BrandPayoutStatus,
  CommissionStatus,
  FulfilmentStatus,
  LogisticsAlertType,
  OrderRefundStatus,
  PaymentMethod,
  WithdrawOwnerType,
  WithdrawRequestStatus,
} from "#generated/prisma/enums.js";
import { createAdminSessionWithPlatformPermissions } from "#test/integration/auth-helpers.js";
import { testApp } from "#test/integration/test-app.js";
import { uniquePhone } from "#test/integration/unique-values.js";
import {
  createBrandWithMember,
  createOpenPolicy,
  createUser,
  createVerifiedBrandBankAccount,
  grantAvailableBrandPayout,
  grantAvailableCommission,
} from "#test/integration/withdraw-fixtures.js";

import { lockOwnedBrandsAndAssertSuspended } from "./account-closure.brand.js";

const { sendEmailMock } = vi.hoisted(() => ({ sendEmailMock: vi.fn() }));

vi.mock("#lib/email.utils.js", () => ({ sendEmail: sendEmailMock }));

const BRAND_BALANCE = 1_000;
const DAY_MS = 24 * 60 * 60 * 1_000;
const WELL_PAST_RETURN_WINDOW = new Date(Date.now() - 365 * DAY_MS);

beforeEach(() => {
  sendEmailMock.mockReset();
  sendEmailMock.mockResolvedValue(true);
});

const setUpSuspendedBrandWithPendingClosure = async () => {
  const { brand, member } = await createBrandWithMember();
  await prisma.brand.update({ where: { id: brand.id }, data: { accountStatus: "SUSPENDED" } });
  const closureRequest = await prisma.accountClosureRequest.create({
    data: {
      userId: member.id,
      source: AccountClosureSource.SELF_SERVICE,
      confirmationCode: `code-${member.id}`,
    },
  });
  return { brand, member, closureRequest };
};

const completeClosure = (requestId: string, authHeader: string) =>
  request(testApp)
    .post(`/api/platform/account-closure-requests/${requestId}/complete`)
    .set("Authorization", authHeader)
    .send({ note: "Confirmed with the account holder" });

const createBrandOrderGroup = async (
  brandId: string,
  group: { status: FulfilmentStatus; deliveredAt?: Date },
) => {
  const buyer = await createUser();
  const order = await prisma.order.create({
    data: {
      userId: buyer.id,
      fullName: "Buyer",
      phone: uniquePhone(),
      address: "Somewhere",
      city: "Kathmandu",
      paymentMethod: PaymentMethod.COD,
      subtotal: 1,
      deliveryFee: 0,
      total: 1,
    },
  });
  const fulfilmentGroup = await prisma.orderFulfilmentGroup.create({
    data: { orderId: order.id, brandId, ...group },
  });
  return { order, fulfilmentGroup };
};

describe("completing a brand owner's closure settles the brand first", () => {
  it("completes once nothing is outstanding for the brand", async () => {
    const staff = await createAdminSessionWithPlatformPermissions("platform:withdraw:manage");
    const { member, closureRequest } = await setUpSuspendedBrandWithPendingClosure();

    const response = await completeClosure(closureRequest.id, staff.authHeader);

    expect(response.status).toBe(HTTP_STATUS.OK);
    const { accountStatus } = await prisma.user.findUniqueOrThrow({ where: { id: member.id } });
    expect(accountStatus).toBe(AccountStatus.CLOSURE_REQUESTED);
  });

  it.each([FulfilmentStatus.PLACED, FulfilmentStatus.PACKED, FulfilmentStatus.SHIPPED])(
    "is blocked while an order is %s",
    async (status) => {
      const staff = await createAdminSessionWithPlatformPermissions("platform:withdraw:manage");
      const { brand, closureRequest } = await setUpSuspendedBrandWithPendingClosure();
      await createBrandOrderGroup(brand.id, { status });

      const response = await completeClosure(closureRequest.id, staff.authHeader);

      expect(response.status).toBe(HTTP_STATUS.CONFLICT);
      expect(response.body.details).toEqual({ reasons: ["BRAND_ORDERS_OPEN"] });
    },
  );

  it("is blocked while a delivered order is inside its return window", async () => {
    const staff = await createAdminSessionWithPlatformPermissions("platform:withdraw:manage");
    const { brand, closureRequest } = await setUpSuspendedBrandWithPendingClosure();
    await createBrandOrderGroup(brand.id, {
      status: FulfilmentStatus.DELIVERED,
      deliveredAt: new Date(),
    });

    const response = await completeClosure(closureRequest.id, staff.authHeader);

    expect(response.body.details).toEqual({ reasons: ["BRAND_ORDERS_OPEN"] });
  });

  it("is blocked while a refund on a brand order is unsettled", async () => {
    const staff = await createAdminSessionWithPlatformPermissions("platform:withdraw:manage");
    const { brand, closureRequest } = await setUpSuspendedBrandWithPendingClosure();
    const { order } = await createBrandOrderGroup(brand.id, {
      status: FulfilmentStatus.DELIVERED,
      deliveredAt: WELL_PAST_RETURN_WINDOW,
    });
    await prisma.orderRefund.create({
      data: {
        orderId: order.id,
        cause: "CUSTOMER_CANCELLED",
        reason: "Cancelled",
        status: OrderRefundStatus.PENDING,
        goodsAmount: 1,
        feeAmount: 0,
        totalAmount: 1,
      },
    });

    const response = await completeClosure(closureRequest.id, staff.authHeader);

    expect(response.body.details).toEqual({ reasons: ["BRAND_ORDERS_OPEN"] });
  });

  it("is blocked while a delivery dispute on a brand order is open", async () => {
    const staff = await createAdminSessionWithPlatformPermissions("platform:withdraw:manage");
    const { brand, closureRequest } = await setUpSuspendedBrandWithPendingClosure();
    const { order, fulfilmentGroup } = await createBrandOrderGroup(brand.id, {
      status: FulfilmentStatus.DELIVERED,
      deliveredAt: WELL_PAST_RETURN_WINDOW,
    });
    await prisma.logisticsAlert.create({
      data: {
        alertType: LogisticsAlertType.DELIVERY_DISPUTED,
        subjectKey: fulfilmentGroup.id,
        orderId: order.id,
        fulfilmentGroupId: fulfilmentGroup.id,
      },
    });

    const response = await completeClosure(closureRequest.id, staff.authHeader);

    expect(response.body.details).toEqual({ reasons: ["BRAND_ORDERS_OPEN"] });
  });

  it("is blocked while a brand payout is still pending", async () => {
    const staff = await createAdminSessionWithPlatformPermissions("platform:withdraw:manage");
    const { brand, closureRequest } = await setUpSuspendedBrandWithPendingClosure();
    await grantAvailableBrandPayout(brand.id, BRAND_BALANCE);
    await prisma.brandPayout.updateMany({
      where: { brandId: brand.id },
      data: { status: BrandPayoutStatus.PENDING },
    });

    const response = await completeClosure(closureRequest.id, staff.authHeader);

    expect(response.body.details).toEqual({ reasons: ["BRAND_EARNINGS_PENDING"] });
  });

  it("is blocked while a held build commission is not available", async () => {
    const staff = await createAdminSessionWithPlatformPermissions("platform:withdraw:manage");
    const { brand, closureRequest } = await setUpSuspendedBrandWithPendingClosure();
    const creator = await createUser();
    const { id: commissionId } = await grantAvailableCommission(creator.id, BRAND_BALANCE);
    await prisma.creatorCommission.update({
      where: { id: commissionId },
      data: {
        creatorId: null,
        recipientBrandId: brand.id,
        status: CommissionStatus.AVAILABLE,
        heldAt: new Date(),
      },
    });

    const response = await completeClosure(closureRequest.id, staff.authHeader);

    expect(response.body.details).toEqual({ reasons: ["BRAND_EARNINGS_PENDING"] });
  });

  it("is blocked while the brand has an unwithdrawn balance", async () => {
    const staff = await createAdminSessionWithPlatformPermissions("platform:withdraw:manage");
    const { brand, closureRequest } = await setUpSuspendedBrandWithPendingClosure();
    await grantAvailableBrandPayout(brand.id, BRAND_BALANCE);

    const response = await completeClosure(closureRequest.id, staff.authHeader);

    expect(response.body.details).toEqual({ reasons: ["BRAND_BALANCE_TO_WITHDRAW"] });
  });

  it("is blocked while a business withdrawal is open", async () => {
    const staff = await createAdminSessionWithPlatformPermissions("platform:withdraw:manage");
    const { brand, member, closureRequest } = await setUpSuspendedBrandWithPendingClosure();
    const bankAccount = await createVerifiedBrandBankAccount(brand.id);
    const policy = await createOpenPolicy(WithdrawOwnerType.BUSINESS);
    await prisma.withdrawRequest.create({
      data: {
        ownerType: WithdrawOwnerType.BUSINESS,
        brandId: brand.id,
        requestedById: member.id,
        brandBankAccountId: bankAccount.id,
        policyId: policy.id,
        amount: BRAND_BALANCE,
        status: WithdrawRequestStatus.PENDING,
      },
    });

    const response = await completeClosure(closureRequest.id, staff.authHeader);

    expect(response.body.details).toEqual({ reasons: ["BRAND_WITHDRAWAL_IN_PROGRESS"] });
  });
});

describe("lockOwnedBrandsAndAssertSuspended", () => {
  it("refuses while an owned brand is open for business", async () => {
    const { member } = await createBrandWithMember();

    await expect(
      prisma.$transaction((tx) => lockOwnedBrandsAndAssertSuspended(member.id, tx)),
    ).rejects.toMatchObject({ code: "SHOP_STILL_OPEN" });
  });

  it("passes once the owned brand is suspended", async () => {
    const { brand, member } = await createBrandWithMember();
    await prisma.brand.update({
      where: { id: brand.id },
      data: { accountStatus: AccountStatus.SUSPENDED },
    });

    await expect(
      prisma.$transaction((tx) => lockOwnedBrandsAndAssertSuspended(member.id, tx)),
    ).resolves.toBeUndefined();
  });

  it("passes for a user who owns no brand", async () => {
    const user = await createUser();

    await expect(
      prisma.$transaction((tx) => lockOwnedBrandsAndAssertSuspended(user.id, tx)),
    ).resolves.toBeUndefined();
  });
});

import { randomUUID } from "node:crypto";

import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";

import { HTTP_STATUS } from "#constants/http.constants.js";
import { prisma } from "#db/prisma.js";
import {
  BrandPayoutStatus,
  CommissionScope,
  CommissionSource,
  CouponRedemptionStatus,
  CouponType,
  DeliveryPartnerConnection,
  FulfilmentStatus,
  OrderRefundCause,
  PartnerBookingStatus,
  PaymentMethod,
  PaymentTransactionStatus,
  PaymentTransactionType,
  ProductStatus,
  UserRole,
} from "#generated/prisma/enums.js";
import { redis } from "#redis/redis.client.js";
import { createAdminSession } from "#test/integration/auth-helpers.js";
import {
  createDeliveryPartnerCoveringLocations,
  createHub,
} from "#test/integration/hub-fixtures.js";
import { ensureProductType } from "#test/integration/product-fixtures.js";
import { testApp } from "#test/integration/test-app.js";
import { uniquePhone } from "#test/integration/unique-values.js";

const MONEY_BREAKDOWN_PATH = "/api/admin/financial-rollup/money-breakdown?range=all";
const ITEM_PRICE = 1000;
const KHALTI_RATE_BASIS_POINTS = 200;
const ESEWA_RATE_BASIS_POINTS = 100;

beforeEach(async () => {
  await redis.flushdb();
});

const createUser = async (role: UserRole = UserRole.CUSTOMER) => {
  const suffix = randomUUID().slice(0, 8);
  return prisma.user.create({
    data: {
      email: `margin-tester-${suffix}@outfiqe.test`,
      name: "Margin Tester",
      handle: `margin-tester-${suffix}`,
      phone: uniquePhone(),
      passwordHash: "not-used-in-tests",
      role,
    },
  });
};

const createBrandWithProduct = async () => {
  const brand = await prisma.brand.create({
    data: {
      name: `Margin Brand ${randomUUID().slice(0, 6)}`,
      contactName: "Contact",
      email: `${randomUUID()}@brand.outfiqe.test`,
      phone: uniquePhone(),
      instagram: `@${randomUUID().slice(0, 8)}`,
    },
  });
  const product = await prisma.product.create({
    data: {
      brandId: brand.id,
      name: "Item",
      price: ITEM_PRICE,
      productTypeId: await ensureProductType(),
      status: ProductStatus.APPROVED,
    },
  });
  const size = await prisma.productSize.create({
    data: { productId: product.id, label: "M", stock: 5 },
  });
  return { brand, product, size };
};

type PaidOrderOptions = {
  paymentMethod?: PaymentMethod;
  deliveryFee?: number;
  codFee?: number;
  gatewayFeeRateBasisPoints?: number | null;
  fulfilmentStatus?: FulfilmentStatus;
};

const createPaidOrder = async ({
  paymentMethod = PaymentMethod.KHALTI,
  deliveryFee = 0,
  codFee = 0,
  gatewayFeeRateBasisPoints = null,
  fulfilmentStatus = FulfilmentStatus.PLACED,
}: PaidOrderOptions = {}) => {
  const buyer = await createUser();
  const { brand, product, size } = await createBrandWithProduct();
  const order = await prisma.order.create({
    data: {
      userId: buyer.id,
      fullName: "Buyer",
      phone: uniquePhone(),
      address: "Somewhere",
      city: "Kathmandu",
      paymentMethod,
      fulfilmentStatus,
      subtotal: ITEM_PRICE,
      deliveryFee,
      codFee,
      total: ITEM_PRICE + deliveryFee + codFee,
      gatewayFeeRateBasisPoints,
      items: {
        create: [
          {
            productId: product.id,
            sizeId: size.id,
            qty: 1,
            unitPrice: ITEM_PRICE,
            listUnitPrice: ITEM_PRICE,
          },
        ],
      },
    },
    include: { items: true },
  });
  const orderItemId = order.items[0]?.id;
  if (!orderItemId) throw new Error("order item not created");
  await prisma.paymentTransaction.create({
    data: {
      orderId: order.id,
      provider: paymentMethod,
      type: PaymentTransactionType.PAYMENT,
      status: PaymentTransactionStatus.SUCCEEDED,
    },
  });
  return { order, orderItemId, brandId: brand.id, buyerId: buyer.id };
};

const fetchPlatformMargin = async () => {
  const { authHeader } = await createAdminSession();
  const response = await request(testApp)
    .get(MONEY_BREAKDOWN_PATH)
    .set("Authorization", authHeader);
  expect(response.status).toBe(HTTP_STATUS.OK);
  return response.body.data.platformMargin;
};

type ParcelCostSources = {
  actualFee?: number;
  quotedFee?: number;
  standardFee?: number;
  hasBooking?: boolean;
};

const createParcel = async (
  hub: { id: string },
  partner: { id: string; accounts: { id: string }[] },
  { actualFee, quotedFee, standardFee, hasBooking = true }: ParcelCostSources,
) => {
  const { order } = await createPaidOrder({ paymentMethod: PaymentMethod.COD });
  const shipment = await prisma.shipment.create({
    data: {
      orderId: order.id,
      hubId: hub.id,
      trackingCode: `TRK-${randomUUID().slice(0, 8)}`,
      currency: "NPR",
      codAmountToCollect: order.total,
      weightGrams: 500,
      parcelCount: 1,
    },
  });
  const partnerAccountId = partner.accounts[0]?.id;
  if (!partnerAccountId) throw new Error("partner account not created");
  if (hasBooking) {
    await prisma.shipmentPartnerBooking.create({
      data: {
        shipmentId: shipment.id,
        partnerId: partner.id,
        partnerAccountId,
        merchantReference: `M-${randomUUID().slice(0, 8)}`,
        connection: DeliveryPartnerConnection.MANUAL,
        status: PartnerBookingStatus.BOOKED,
        partnerReference: `P-${randomUUID().slice(0, 8)}`,
        bookedAt: new Date(),
        partnerFee: quotedFee ?? null,
        standardParcelFee: standardFee ?? null,
      },
    });
  }
  if (actualFee !== undefined) {
    const remittance = await prisma.codRemittance.create({
      data: {
        partnerId: partner.id,
        reference: `REM-${randomUUID().slice(0, 8)}`,
        currency: "NPR",
        receivedAt: new Date(),
        collectedAmount: order.total,
        partnerFeeAmount: actualFee,
        receivedAmount: order.total - actualFee,
      },
    });
    await prisma.codRemittanceLine.create({
      data: {
        remittanceId: remittance.id,
        shipmentId: shipment.id,
        collectedAmount: order.total,
        partnerFeeAmount: actualFee,
      },
    });
  }
};

describe("GET /api/admin/financial-rollup/money-breakdown platformMargin", () => {
  it("charges the gateway rate on items and delivery together, and keeps the delivery income", async () => {
    const DELIVERY_FEE = 100;
    await createPaidOrder({
      paymentMethod: PaymentMethod.KHALTI,
      deliveryFee: DELIVERY_FEE,
      gatewayFeeRateBasisPoints: KHALTI_RATE_BASIS_POINTS,
    });

    const platformMargin = await fetchPlatformMargin();

    expect(platformMargin.gatewayCosts).toBe(22);
    expect(platformMargin.deliveryIncome).toBe(DELIVERY_FEE);
  });

  it("keeps the gateway cost of a paid order that was cancelled afterwards", async () => {
    const { order } = await createPaidOrder({
      paymentMethod: PaymentMethod.ESEWA,
      gatewayFeeRateBasisPoints: ESEWA_RATE_BASIS_POINTS,
      fulfilmentStatus: FulfilmentStatus.CANCELLED,
    });
    const admin = await createUser(UserRole.ADMIN);
    await prisma.orderRefund.create({
      data: {
        orderId: order.id,
        cause: OrderRefundCause.CUSTOMER_CANCELLED,
        reason: "Changed my mind",
        goodsAmount: ITEM_PRICE,
        feeAmount: 0,
        totalAmount: ITEM_PRICE,
        requestedById: admin.id,
      },
    });

    const platformMargin = await fetchPlatformMargin();

    expect(platformMargin.gatewayCosts).toBe(10);
  });

  it("charges no gateway cost on cash on delivery and records the handling fee as income", async () => {
    const COD_FEE = 50;
    await createPaidOrder({
      paymentMethod: PaymentMethod.COD,
      codFee: COD_FEE,
      gatewayFeeRateBasisPoints: null,
    });

    const platformMargin = await fetchPlatformMargin();

    expect(platformMargin.gatewayCosts).toBe(0);
    expect(platformMargin.codHandlingIncome).toBe(COD_FEE);
  });

  it("prefers the actual courier fee, then the quote, then the standard fee, and counts parcels with none", async () => {
    const hub = await createHub();
    const partner = await createDeliveryPartnerCoveringLocations({
      hubId: hub.id,
      locationIds: [],
    });
    await createParcel(hub, partner, { actualFee: 80, quotedFee: 100, standardFee: 60 });
    await createParcel(hub, partner, { quotedFee: 120, standardFee: 60 });
    await createParcel(hub, partner, { standardFee: 60 });
    await createParcel(hub, partner, {});
    await createParcel(hub, partner, { hasBooking: false });

    const { courierCosts } = await fetchPlatformMargin();

    expect(courierCosts).toEqual({
      total: 260,
      actual: 80,
      quoted: 120,
      standard: 60,
      bookedParcels: 4,
      parcelsWithUnknownCost: 1,
    });
  });

  it("charges the coupon cost the platform funded and still holds after a partial release", async () => {
    const { order, buyerId } = await createPaidOrder({ paymentMethod: PaymentMethod.COD });
    const admin = await createUser(UserRole.ADMIN);
    const coupon = await prisma.coupon.create({
      data: {
        code: `MARGIN-${randomUUID().slice(0, 6)}`,
        type: CouponType.FIXED,
        fixedAmount: 70,
        startsAt: new Date(),
        createdById: admin.id,
      },
    });
    await prisma.couponRedemption.create({
      data: {
        couponId: coupon.id,
        userId: buyerId,
        orderId: order.id,
        discountAmount: 70,
        platformFundedAmount: 70,
        releasedAmount: 20,
        status: CouponRedemptionStatus.CONSUMED,
      },
    });

    const platformMargin = await fetchPlatformMargin();

    expect(platformMargin.platformCouponCosts).toBe(50);
  });

  it("adds up refunds Outfiqe covered and refunded delivery fees, and the Build commission paid to brands", async () => {
    const { order, orderItemId, brandId } = await createPaidOrder({
      paymentMethod: PaymentMethod.ESEWA,
      deliveryFee: 100,
      gatewayFeeRateBasisPoints: ESEWA_RATE_BASIS_POINTS,
    });
    const admin = await createUser(UserRole.ADMIN);
    await prisma.orderRefund.create({
      data: {
        orderId: order.id,
        cause: OrderRefundCause.PARTNER_FAILED,
        reason: "Courier lost it",
        goodsAmount: ITEM_PRICE,
        feeAmount: 100,
        totalAmount: ITEM_PRICE + 100,
        requestedById: admin.id,
        lines: {
          create: [{ orderItemId, qty: 1, amount: ITEM_PRICE, coveredByOutfiqe: true }],
        },
      },
    });
    const tier = await prisma.commissionTier.create({
      data: { scope: CommissionScope.OUTFIT_BUILD, minPrice: 0, maxPrice: null, amount: 30 },
    });
    await prisma.creatorCommission.create({
      data: {
        recipientBrandId: brandId,
        orderItemId,
        source: CommissionSource.OUTFIT_BUILD,
        tierId: tier.id,
        amount: 30,
      },
    });

    const platformMargin = await fetchPlatformMargin();

    expect(platformMargin).toMatchObject({
      outfiqeCoveredRefunds: ITEM_PRICE,
      refundedOrderFees: 100,
      buildCommissionsToBrands: 30,
      museCommissions: 0,
    });
  });

  it("works platform profit out from fees, income and every cost", async () => {
    const PLATFORM_FEE = 50;
    const DELIVERY_FEE = 100;
    const { orderItemId, brandId } = await createPaidOrder({
      paymentMethod: PaymentMethod.KHALTI,
      deliveryFee: DELIVERY_FEE,
      gatewayFeeRateBasisPoints: KHALTI_RATE_BASIS_POINTS,
    });
    const admin = await createUser(UserRole.ADMIN);
    const rule = await prisma.platformCommissionRule.create({
      data: { isActive: false, updatedById: admin.id },
    });
    await prisma.brandPayout.create({
      data: {
        orderItemId,
        brandId,
        commissionRuleId: rule.id,
        grossAmount: ITEM_PRICE,
        platformFee: PLATFORM_FEE,
        gatewayFee: 20,
        netAmount: ITEM_PRICE - PLATFORM_FEE,
        status: BrandPayoutStatus.AVAILABLE,
      },
    });

    const platformMargin = await fetchPlatformMargin();

    expect(platformMargin.platformFees).toBe(PLATFORM_FEE);
    expect(platformMargin.platformProfit).toBe(PLATFORM_FEE + DELIVERY_FEE - 22);
  });

  it("is all zeros when nothing has been paid", async () => {
    const platformMargin = await fetchPlatformMargin();

    expect(platformMargin).toMatchObject({
      gatewayCosts: 0,
      platformProfit: 0,
      courierCosts: { total: 0, parcelsWithUnknownCost: 0 },
    });
  });
});

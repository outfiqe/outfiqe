import request from "supertest";
import { describe, expect, it } from "vitest";

import { HTTP_STATUS } from "#constants/http.constants.js";
import { prisma } from "#db/prisma.js";
import { PaymentMethod, PaymentStatus, UserRole } from "#generated/prisma/enums.js";
import { createAdminSession } from "#test/integration/auth-helpers.js";
import {
  authHeaderFor,
  createBuyer,
  createPurchasableProduct,
} from "#test/integration/order-fixtures.js";
import { testApp } from "#test/integration/test-app.js";

const placeStoredOrder = async () => {
  const buyer = await createBuyer();
  const { product, size } = await createPurchasableProduct(1_000);
  const order = await prisma.order.create({
    data: {
      userId: buyer.id,
      fullName: "Example Buyer",
      phone: "9800000000",
      address: "Example Street",
      city: "Kathmandu",
      paymentMethod: PaymentMethod.COD,
      paymentStatus: PaymentStatus.INITIATED,
      subtotal: 1_000,
      deliveryFee: 100,
      total: 1_100,
      items: {
        create: [
          {
            productId: product.id,
            sizeId: size.id,
            qty: 1,
            unitPrice: 1_000,
            listUnitPrice: 1_000,
          },
        ],
      },
    },
  });
  return { order, buyerAuth: authHeaderFor(buyer.id, UserRole.CUSTOMER) };
};

const readReceipt = (path: string, authHeader: string) =>
  request(testApp).get(path).set("Authorization", authHeader);

describe("order receipts", () => {
  it("shows the buyer their own receipt", async () => {
    const { order, buyerAuth } = await placeStoredOrder();

    const response = await readReceipt(`/api/orders/${order.id}/receipt`, buyerAuth);

    expect(response.status).toBe(HTTP_STATUS.OK);
    expect(response.body.data).toMatchObject({
      orderId: order.id,
      amounts: { total: 1_100, deliveryFee: 100 },
      lines: [{ quantity: 1, lineTotal: 1_000 }],
      sellers: [{ details: null }],
      platform: {},
    });
  });

  it("does not show another buyer's receipt", async () => {
    const { order } = await placeStoredOrder();
    const stranger = await createBuyer();

    const response = await readReceipt(
      `/api/orders/${order.id}/receipt`,
      authHeaderFor(stranger.id, UserRole.CUSTOMER),
    );

    expect(response.status).toBe(HTTP_STATUS.NOT_FOUND);
  });

  it("lets the platform orders team read it, and no buyer through that route", async () => {
    const { order, buyerAuth } = await placeStoredOrder();
    const admin = await createAdminSession();

    const asAdmin = await readReceipt(`/api/orders/admin/${order.id}/receipt`, admin.authHeader);
    const asBuyer = await readReceipt(`/api/orders/admin/${order.id}/receipt`, buyerAuth);

    expect(asAdmin.status).toBe(HTTP_STATUS.OK);
    expect(asBuyer.status).toBe(HTTP_STATUS.FORBIDDEN);
  });
});

import { isCrockfordCode, PICKUP_CODE_LENGTH } from "@outfiqe/utils";
import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";

import { HTTP_STATUS } from "#constants/http.constants.js";
import { prisma } from "#db/prisma.js";
import { FulfilmentMode, PaymentMethod, PickupStatus, UserRole } from "#generated/prisma/enums.js";
import { redis } from "#redis/redis.client.js";
import { createAdminSession } from "#test/integration/auth-helpers.js";
import {
  createCoveredPickupArea,
  createDefaultPickupLocation,
  createDeliveryPartnerCovering,
} from "#test/integration/logistics-fixtures.js";
import {
  authHeaderFor,
  CHECKOUT_READY_CITY,
  createActiveCommissionRule,
  createBuyer,
  createDefaultDeliveryZone,
  createPurchasableProduct,
} from "#test/integration/order-fixtures.js";
import { testApp } from "#test/integration/test-app.js";

const PRODUCT_PRICE = 1000;
const COVERED_CITY = "Lalitpur";
const CITY_NO_HUB_PICKS_UP_FROM = "Pokhara";

beforeEach(async () => {
  await redis.flushdb();
});

const submitCheckout = async (
  productId: string,
  sizeId: string,
  city: string,
  paymentMethod: PaymentMethod = PaymentMethod.COD,
) => {
  const buyer = await createBuyer();
  return request(testApp)
    .post("/api/orders/checkout")
    .set("Authorization", authHeaderFor(buyer.id, UserRole.CUSTOMER))
    .send({
      fullName: "Test Buyer",
      phone: "9812345678",
      address: "Pulchowk Road",
      city,
      paymentMethod,
      buyNow: { productId, sizeId, qty: 1 },
    });
};

const checkOut = async (productId: string, sizeId: string, city: string) => {
  const response = await submitCheckout(productId, sizeId, city);
  expect(response.status).toBe(HTTP_STATUS.CREATED);
  return prisma.order.findUniqueOrThrow({
    where: { id: response.body.data.id },
    include: { fulfilmentGroups: true },
  });
};

const prepareCheckout = async () => {
  const { userId: adminId } = await createAdminSession();
  await createActiveCommissionRule(adminId);
  await createDefaultDeliveryZone();
  return createPurchasableProduct(PRODUCT_PRICE);
};

const askDeliveryCoverage = async (city: string, buyNowProductId?: string) => {
  const buyer = await createBuyer();
  return request(testApp)
    .get("/api/orders/checkout/delivery-coverage")
    .query(buyNowProductId ? { city, buyNowProductId } : { city })
    .set("Authorization", authHeaderFor(buyer.id, UserRole.CUSTOMER));
};

describe("checkout fulfilment plan", () => {
  it("records country, currency and the international phone on every order", async () => {
    const { product, size } = await prepareCheckout();

    const order = await checkOut(product.id, size.id, CHECKOUT_READY_CITY);

    expect(order).toMatchObject({
      countryCode: "NP",
      currency: "NPR",
      phoneE164: "+9779812345678",
      promisedDeliveryFrom: null,
      promisedDeliveryBy: null,
    });
  });

  it("sends every brand through the hub that covers its pickup location", async () => {
    const { brand, product, size } = await prepareCheckout();
    const { hub, zone } = await createCoveredPickupArea([COVERED_CITY]);
    await createDeliveryPartnerCovering({ hubId: hub.id, deliveryZoneIds: [zone.id] });
    const pickupLocation = await createDefaultPickupLocation(brand.id, COVERED_CITY);

    const order = await checkOut(product.id, size.id, COVERED_CITY);

    const [group] = order.fulfilmentGroups;
    expect(group).toMatchObject({
      fulfilmentMode: FulfilmentMode.OUTFIQE_LOGISTICS,
      pickupStatus: PickupStatus.AWAITING_BRAND,
      hubId: hub.id,
      pickupLocationId: pickupLocation.id,
    });
    expect(isCrockfordCode(group?.pickupCode ?? "", PICKUP_CODE_LENGTH)).toBe(true);
  });

  it("refuses the order when no hub picks up from the brand's pickup location", async () => {
    const { brand, product, size } = await prepareCheckout();
    await createDefaultPickupLocation(brand.id, CITY_NO_HUB_PICKS_UP_FROM);

    const response = await submitCheckout(product.id, size.id, CHECKOUT_READY_CITY);

    expect(response.status).toBe(HTTP_STATUS.UNPROCESSABLE_ENTITY);
    expect(response.body).toMatchObject({
      code: "DELIVERY_UNAVAILABLE",
      details: { brandIds: [brand.id] },
    });
    expect(await prisma.order.count()).toBe(0);
  });

  it("refuses the order when no delivery partner reaches the customer from the hub", async () => {
    const { brand, product, size } = await prepareCheckout();
    await createCoveredPickupArea([COVERED_CITY]);
    await createDefaultPickupLocation(brand.id, COVERED_CITY);

    const response = await submitCheckout(product.id, size.id, COVERED_CITY);

    expect(response.status).toBe(HTTP_STATUS.UNPROCESSABLE_ENTITY);
    expect(response.body.code).toBe("DELIVERY_UNAVAILABLE");
  });

  it("refuses cash on delivery when the only partner doesn't collect cash", async () => {
    const { brand, product, size } = await prepareCheckout();
    const { hub, zone } = await createCoveredPickupArea([COVERED_CITY]);
    await createDeliveryPartnerCovering({
      hubId: hub.id,
      deliveryZoneIds: [zone.id],
      supportsCod: false,
    });
    await createDefaultPickupLocation(brand.id, COVERED_CITY);

    const response = await submitCheckout(product.id, size.id, COVERED_CITY);

    expect(response.status).toBe(HTTP_STATUS.UNPROCESSABLE_ENTITY);
    expect(response.body.code).toBe("COD_UNAVAILABLE_AREA");
  });

  it("snapshots the delivery promise from the delivery city's zone", async () => {
    const { brand, product, size } = await prepareCheckout();
    const { hub, zone } = await createCoveredPickupArea([COVERED_CITY]);
    await createDeliveryPartnerCovering({ hubId: hub.id, deliveryZoneIds: [zone.id] });
    await createDefaultPickupLocation(brand.id, COVERED_CITY);

    const order = await checkOut(product.id, size.id, COVERED_CITY);

    expect(order.promisedDeliveryFrom).not.toBeNull();
    expect(order.promisedDeliveryBy).not.toBeNull();
    expect(order.promisedDeliveryBy?.getTime()).toBeGreaterThanOrEqual(
      order.promisedDeliveryFrom?.getTime() ?? Number.POSITIVE_INFINITY,
    );
  });
});

describe("GET /api/orders/checkout/delivery-coverage", () => {
  it("says a covered address can take the order and cash on delivery", async () => {
    const { product } = await prepareCheckout();

    const response = await askDeliveryCoverage(CHECKOUT_READY_CITY, product.id);

    expect(response.status).toBe(HTTP_STATUS.OK);
    expect(response.body.data).toEqual({
      canDeliver: true,
      canPayCashOnDelivery: true,
      undeliverableBrands: [],
    });
  });

  it("names the brands it can't deliver to the address", async () => {
    const { brand, product } = await prepareCheckout();
    await createDefaultPickupLocation(brand.id, CITY_NO_HUB_PICKS_UP_FROM);

    const response = await askDeliveryCoverage(CHECKOUT_READY_CITY, product.id);

    expect(response.body.data).toEqual({
      canDeliver: false,
      canPayCashOnDelivery: false,
      undeliverableBrands: [{ id: brand.id, name: brand.name }],
    });
  });

  it("offers only online payment when no partner there collects cash", async () => {
    const { brand, product } = await prepareCheckout();
    const { hub, zone } = await createCoveredPickupArea([COVERED_CITY]);
    await createDeliveryPartnerCovering({
      hubId: hub.id,
      deliveryZoneIds: [zone.id],
      supportsCod: false,
    });
    await createDefaultPickupLocation(brand.id, COVERED_CITY);

    const response = await askDeliveryCoverage(COVERED_CITY, product.id);

    expect(response.body.data).toMatchObject({ canDeliver: true, canPayCashOnDelivery: false });
  });

  it("checks the shopper's bag when no buy-now product is given", async () => {
    const { brand, product, size } = await prepareCheckout();
    await createDefaultPickupLocation(brand.id, CITY_NO_HUB_PICKS_UP_FROM);
    const buyer = await createBuyer();
    const cart = await prisma.cart.create({ data: { userId: buyer.id } });
    await prisma.cartItem.create({
      data: { cartId: cart.id, productId: product.id, sizeId: size.id, qty: 1 },
    });

    const response = await request(testApp)
      .get("/api/orders/checkout/delivery-coverage")
      .query({ city: CHECKOUT_READY_CITY })
      .set("Authorization", authHeaderFor(buyer.id, UserRole.CUSTOMER));

    expect(response.body.data).toMatchObject({
      canDeliver: false,
      undeliverableBrands: [{ id: brand.id, name: brand.name }],
    });
  });

  it("can't deliver to a city no zone lists", async () => {
    await prepareCheckout();

    const response = await askDeliveryCoverage("Nowhereville");

    expect(response.status).toBe(HTTP_STATUS.OK);
    expect(response.body.data).toEqual({
      canDeliver: false,
      canPayCashOnDelivery: false,
      undeliverableBrands: [],
    });
  });
});

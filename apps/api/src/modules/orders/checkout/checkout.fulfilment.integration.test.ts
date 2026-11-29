import { isCrockfordCode, PICKUP_CODE_LENGTH } from "@outfiqe/utils";
import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";

import { HTTP_STATUS } from "#constants/http.constants.js";
import { prisma } from "#db/prisma.js";
import { FulfilmentMode, PaymentMethod, PickupStatus, UserRole } from "#generated/prisma/enums.js";
import { redis } from "#redis/redis.client.js";
import { createAdminSession } from "#test/integration/auth-helpers.js";
import {
  checkoutReadyLocationId,
  findSeededDistrict,
  findSeededMunicipality,
} from "#test/integration/location-fixtures.js";
import {
  createCoveredPickupArea,
  createDefaultPickupLocation,
  createDeliveryPartnerCoveringLocations,
} from "#test/integration/logistics-fixtures.js";
import {
  authHeaderFor,
  createActiveCommissionRule,
  createBuyer,
  createDefaultDeliveryZone,
  createPurchasableProduct,
  priceLocationsInZone,
} from "#test/integration/order-fixtures.js";
import { testApp } from "#test/integration/test-app.js";

const PRODUCT_PRICE = 1000;
const FREE_DELIVERY_THRESHOLD = 5000;
const STANDARD_DELIVERY_FEE = 100;
const COD_HANDLING_FEE = 30;
const PRICIER_PRODUCT_PRICE = 6000;
const COVERED_MUNICIPALITY = "Lalitpur";
const COVERED_DISTRICT = "Lalitpur";
const UNCOVERED_MUNICIPALITY = "Pokhara";
const UNCOVERED_DISTRICT = "Kaski";
const PROMISE_MIN_DELIVERY_DAYS = 1;
const PROMISE_MAX_DELIVERY_DAYS = 2;
const CHECKOUT_READY_LABEL = "Kathmandu, Kathmandu";
const UNKNOWN_LOCATION_ID = "00000000-0000-4000-8000-000000000009";

beforeEach(async () => {
  await redis.flushdb();
});

const findCoveredLocationId = async () =>
  (await findSeededMunicipality(COVERED_MUNICIPALITY, COVERED_DISTRICT)).id;

const findUncoveredLocationId = async () =>
  (await findSeededMunicipality(UNCOVERED_MUNICIPALITY, UNCOVERED_DISTRICT)).id;

const submitCheckout = async (
  productId: string,
  sizeId: string,
  locationId: string,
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
      locationId,
      paymentMethod,
      buyNow: { productId, sizeId, qty: 1 },
    });
};

const checkOut = async (productId: string, sizeId: string, locationId: string) => {
  const response = await submitCheckout(productId, sizeId, locationId);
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

const askDeliveryCoverage = async (
  locationId: string,
  buyNowLine?: { productId: string; qty?: number },
) => {
  const buyer = await createBuyer();
  return request(testApp)
    .get("/api/orders/checkout/delivery-coverage")
    .query(
      buyNowLine
        ? { locationId, buyNowProductId: buyNowLine.productId, buyNowQty: buyNowLine.qty }
        : { locationId },
    )
    .set("Authorization", authHeaderFor(buyer.id, UserRole.CUSTOMER));
};

describe("checkout fulfilment plan", () => {
  it("records country, currency and the international phone on every order", async () => {
    const { product, size } = await prepareCheckout();

    const order = await checkOut(product.id, size.id, await checkoutReadyLocationId());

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
    const coveredLocationId = await findCoveredLocationId();
    const { hub } = await createCoveredPickupArea([coveredLocationId]);
    await createDeliveryPartnerCoveringLocations({
      hubId: hub.id,
      locationIds: [coveredLocationId],
    });
    const pickupLocation = await createDefaultPickupLocation(brand.id, coveredLocationId);

    const order = await checkOut(product.id, size.id, coveredLocationId);

    const [group] = order.fulfilmentGroups;
    expect(group).toMatchObject({
      fulfilmentMode: FulfilmentMode.OUTFIQE_LOGISTICS,
      pickupStatus: PickupStatus.AWAITING_BRAND,
      hubId: hub.id,
      pickupLocationId: pickupLocation.id,
    });
    expect(isCrockfordCode(group?.pickupCode ?? "", PICKUP_CODE_LENGTH)).toBe(true);
  });

  it("stores the delivery location on the order with its label as the city", async () => {
    const { product, size } = await prepareCheckout();
    const locationId = await checkoutReadyLocationId();

    const order = await checkOut(product.id, size.id, locationId);

    expect(order).toMatchObject({ locationId, city: CHECKOUT_READY_LABEL });
  });

  it("refuses the order when no hub picks up from the brand's pickup location", async () => {
    const { brand, product, size } = await prepareCheckout();
    await createDefaultPickupLocation(brand.id, await findUncoveredLocationId());

    const response = await submitCheckout(product.id, size.id, await checkoutReadyLocationId());

    expect(response.status).toBe(HTTP_STATUS.UNPROCESSABLE_ENTITY);
    expect(response.body).toMatchObject({
      code: "DELIVERY_UNAVAILABLE",
      details: { brandIds: [brand.id] },
    });
    expect(await prisma.order.count()).toBe(0);
  });

  it("refuses the order when the brand's default pickup location has no place on the map", async () => {
    const { brand, product, size } = await prepareCheckout();
    await prisma.brandPickupLocation.updateMany({
      where: { brandId: brand.id },
      data: { locationId: null },
    });

    const response = await submitCheckout(product.id, size.id, await checkoutReadyLocationId());

    expect(response.status).toBe(HTTP_STATUS.UNPROCESSABLE_ENTITY);
    expect(response.body.code).toBe("DELIVERY_UNAVAILABLE");
    expect(await prisma.order.count()).toBe(0);
  });

  it("refuses the order when no delivery partner reaches the customer from the hub", async () => {
    const { brand, product, size } = await prepareCheckout();
    const coveredLocationId = await findCoveredLocationId();
    await createCoveredPickupArea([coveredLocationId]);
    await createDefaultPickupLocation(brand.id, coveredLocationId);

    const response = await submitCheckout(product.id, size.id, coveredLocationId);

    expect(response.status).toBe(HTTP_STATUS.UNPROCESSABLE_ENTITY);
    expect(response.body.code).toBe("DELIVERY_UNAVAILABLE");
  });

  it("refuses cash on delivery when the only partner doesn't collect cash", async () => {
    const { brand, product, size } = await prepareCheckout();
    const coveredLocationId = await findCoveredLocationId();
    const { hub } = await createCoveredPickupArea([coveredLocationId]);
    await createDeliveryPartnerCoveringLocations({
      hubId: hub.id,
      locationIds: [coveredLocationId],
      supportsCod: false,
    });
    await createDefaultPickupLocation(brand.id, coveredLocationId);

    const response = await submitCheckout(product.id, size.id, coveredLocationId);

    expect(response.status).toBe(HTTP_STATUS.UNPROCESSABLE_ENTITY);
    expect(response.body.code).toBe("COD_UNAVAILABLE_AREA");
  });

  it("covers a municipality through a hub and partner that cover its whole district", async () => {
    const { brand, product, size } = await prepareCheckout();
    const coveredLocationId = await findCoveredLocationId();
    const district = await findSeededDistrict(COVERED_DISTRICT);
    const { hub } = await createCoveredPickupArea([district.id]);
    await createDeliveryPartnerCoveringLocations({ hubId: hub.id, locationIds: [district.id] });
    await createDefaultPickupLocation(brand.id, coveredLocationId);

    const order = await checkOut(product.id, size.id, coveredLocationId);

    expect(order.fulfilmentGroups[0]?.hubId).toBe(hub.id);
  });

  it("snapshots the delivery promise from the delivery location's zone", async () => {
    const { brand, product, size } = await prepareCheckout();
    const coveredLocationId = await findCoveredLocationId();
    const { hub } = await createCoveredPickupArea([coveredLocationId]);
    await createDeliveryPartnerCoveringLocations({
      hubId: hub.id,
      locationIds: [coveredLocationId],
    });
    await createDefaultPickupLocation(brand.id, coveredLocationId);
    const valleyZone = await prisma.deliveryZone.create({
      data: {
        name: "Valley",
        standardDeliveryFee: STANDARD_DELIVERY_FEE,
        freeDeliveryThreshold: FREE_DELIVERY_THRESHOLD,
        codHandlingFee: 0,
        minDeliveryDays: PROMISE_MIN_DELIVERY_DAYS,
        maxDeliveryDays: PROMISE_MAX_DELIVERY_DAYS,
      },
    });
    await priceLocationsInZone(valleyZone.id, [coveredLocationId]);

    const order = await checkOut(product.id, size.id, coveredLocationId);

    expect(order.promisedDeliveryFrom).not.toBeNull();
    expect(order.promisedDeliveryBy).not.toBeNull();
    expect(order.promisedDeliveryBy?.getTime()).toBeGreaterThanOrEqual(
      order.promisedDeliveryFrom?.getTime() ?? Number.POSITIVE_INFINITY,
    );
  });
});

describe("GET /api/orders/checkout/delivery-coverage", () => {
  it("says a covered address can take the order and cash on delivery, with a quote", async () => {
    const { product } = await prepareCheckout();

    const response = await askDeliveryCoverage(await checkoutReadyLocationId(), {
      productId: product.id,
    });

    expect(response.status).toBe(HTTP_STATUS.OK);
    expect(response.body.data).toEqual({
      canDeliver: true,
      canPayCashOnDelivery: true,
      isAreaServed: true,
      undeliverableBrands: [],
      quote: {
        deliveryFee: STANDARD_DELIVERY_FEE,
        codHandlingFee: 0,
        freeDeliveryThreshold: FREE_DELIVERY_THRESHOLD,
        estimatedDelivery: null,
      },
    });
  });

  it("quotes the same fees the placed order carries", async () => {
    const { product, size } = await prepareCheckout();
    await prisma.deliveryZone.updateMany({
      where: { isDefault: true },
      data: { codHandlingFee: COD_HANDLING_FEE },
    });
    const locationId = await checkoutReadyLocationId();

    const coverage = await askDeliveryCoverage(locationId, { productId: product.id });
    const order = await checkOut(product.id, size.id, locationId);

    expect(coverage.body.data.quote).toMatchObject({
      deliveryFee: order.deliveryFee,
      codHandlingFee: order.codFee,
    });
    expect(order.codFee).toBe(COD_HANDLING_FEE);
  });

  it("quotes free delivery once the buy-now line reaches the threshold", async () => {
    await prepareCheckout();
    const { product } = await createPurchasableProduct(PRICIER_PRODUCT_PRICE);

    const response = await askDeliveryCoverage(await checkoutReadyLocationId(), {
      productId: product.id,
    });

    expect(response.body.data.quote).toMatchObject({ deliveryFee: 0 });
  });

  it("counts the buy-now quantity toward the free-delivery threshold", async () => {
    const { product } = await prepareCheckout();

    const response = await askDeliveryCoverage(await checkoutReadyLocationId(), {
      productId: product.id,
      qty: FREE_DELIVERY_THRESHOLD / PRODUCT_PRICE,
    });

    expect(response.body.data.quote).toMatchObject({ deliveryFee: 0 });
  });

  it("has no quote while the shopper's bag is empty", async () => {
    await prepareCheckout();

    const response = await askDeliveryCoverage(await checkoutReadyLocationId());

    expect(response.status).toBe(HTTP_STATUS.OK);
    expect(response.body.data).toMatchObject({
      canDeliver: true,
      isAreaServed: true,
      quote: null,
    });
  });

  it("names the brands it can't deliver to the address", async () => {
    const { brand, product } = await prepareCheckout();
    await createDefaultPickupLocation(brand.id, await findUncoveredLocationId());

    const response = await askDeliveryCoverage(await checkoutReadyLocationId(), {
      productId: product.id,
    });

    expect(response.body.data).toMatchObject({
      canDeliver: false,
      canPayCashOnDelivery: false,
      isAreaServed: true,
      undeliverableBrands: [{ id: brand.id, name: brand.name }],
    });
  });

  it("offers only online payment when no partner there collects cash", async () => {
    const { brand, product } = await prepareCheckout();
    const coveredLocationId = await findCoveredLocationId();
    const { hub } = await createCoveredPickupArea([coveredLocationId]);
    await createDeliveryPartnerCoveringLocations({
      hubId: hub.id,
      locationIds: [coveredLocationId],
      supportsCod: false,
    });
    await createDefaultPickupLocation(brand.id, coveredLocationId);

    const response = await askDeliveryCoverage(coveredLocationId, { productId: product.id });

    expect(response.body.data).toMatchObject({ canDeliver: true, canPayCashOnDelivery: false });
  });

  it("checks the shopper's bag when no buy-now product is given", async () => {
    const { brand, product, size } = await prepareCheckout();
    await createDefaultPickupLocation(brand.id, await findUncoveredLocationId());
    const buyer = await createBuyer();
    const cart = await prisma.cart.create({ data: { userId: buyer.id } });
    await prisma.cartItem.create({
      data: { cartId: cart.id, productId: product.id, sizeId: size.id, qty: 1 },
    });

    const response = await request(testApp)
      .get("/api/orders/checkout/delivery-coverage")
      .query({ locationId: await checkoutReadyLocationId() })
      .set("Authorization", authHeaderFor(buyer.id, UserRole.CUSTOMER));

    expect(response.body.data).toMatchObject({
      canDeliver: false,
      undeliverableBrands: [{ id: brand.id, name: brand.name }],
      quote: { deliveryFee: STANDARD_DELIVERY_FEE },
    });
  });

  it("says no courier serves a place nobody delivers to", async () => {
    const { product } = await prepareCheckout();

    const response = await askDeliveryCoverage(await findUncoveredLocationId(), {
      productId: product.id,
    });

    expect(response.status).toBe(HTTP_STATUS.OK);
    expect(response.body.data).toMatchObject({
      canDeliver: false,
      canPayCashOnDelivery: false,
      isAreaServed: false,
    });
  });

  it("refuses a location that isn't a municipality or area", async () => {
    await prepareCheckout();
    const district = await findSeededDistrict(COVERED_DISTRICT);

    const response = await askDeliveryCoverage(district.id);

    expect(response.status).toBe(HTTP_STATUS.UNPROCESSABLE_ENTITY);
    expect(response.body.code).toBe("LOCATION_NOT_SELECTABLE");
  });

  it("refuses a location that doesn't exist", async () => {
    await prepareCheckout();

    const response = await askDeliveryCoverage(UNKNOWN_LOCATION_ID);

    expect(response.status).toBe(HTTP_STATUS.UNPROCESSABLE_ENTITY);
    expect(response.body.code).toBe("LOCATION_NOT_SELECTABLE");
  });
});

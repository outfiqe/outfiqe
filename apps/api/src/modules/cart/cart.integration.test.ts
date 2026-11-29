import { randomUUID } from "node:crypto";

import request from "supertest";
import { describe, expect, it } from "vitest";

import { prisma } from "#db/prisma.js";
import { DiscountType, ProductStatus, UserRole } from "#generated/prisma/enums.js";
import { generateTokenpair } from "#lib/generate-token-pair.utils.js";
import {
  createArea,
  findSeededDistrict,
  findSeededMunicipality,
} from "#test/integration/location-fixtures.js";
import { priceLocationsInZone } from "#test/integration/order-fixtures.js";
import { ensureProductType } from "#test/integration/product-fixtures.js";
import { testApp } from "#test/integration/test-app.js";
import { uniquePhone } from "#test/integration/unique-values.js";

const createBuyer = async () => {
  const suffix = randomUUID().slice(0, 8);
  return prisma.user.create({
    data: {
      email: `buyer-${suffix}@outfiqe.test`,
      name: "Test Buyer",
      handle: `test-buyer-${suffix}`,
      phone: uniquePhone(),
      passwordHash: "not-used-in-tests",
      role: UserRole.CUSTOMER,
    },
  });
};

const authHeaderFor = (userId: string, role: UserRole = UserRole.CUSTOMER) => {
  const { accessToken } = generateTokenpair({ sub: userId, role });
  return `Bearer ${accessToken}`;
};

const createUserWithRole = async (role: UserRole) => {
  const suffix = randomUUID().slice(0, 8);
  return prisma.user.create({
    data: {
      email: `${role.toLowerCase()}-${suffix}@outfiqe.test`,
      name: `Test ${role}`,
      handle: `test-${role.toLowerCase()}-${suffix}`,
      phone: uniquePhone(),
      passwordHash: "not-used-in-tests",
      role,
    },
  });
};

const createDefaultDeliveryZone = () =>
  prisma.deliveryZone.create({
    data: {
      name: "Default Zone",
      isDefault: true,
      standardDeliveryFee: 100,
      freeDeliveryThreshold: 5000,
      codHandlingFee: 0,
    },
  });

const createPurchasableProduct = async (price: number) => {
  const brand = await prisma.brand.create({
    data: {
      name: `Cart Brand ${randomUUID().slice(0, 6)}`,
      contactName: "Brand Contact",
      email: `${randomUUID()}@brand.outfiqe.test`,
      phone: uniquePhone(),
      instagram: `@${randomUUID().slice(0, 8)}`,
    },
  });
  const product = await prisma.product.create({
    data: {
      brandId: brand.id,
      name: "Cart Jacket",
      price,
      productTypeId: await ensureProductType(),
      status: ProductStatus.APPROVED,
    },
  });
  const size = await prisma.productSize.create({
    data: { productId: product.id, label: "M", stock: 10 },
  });
  return { brand, product, size };
};

describe("cart is for shoppers only", () => {
  it("lets a CUSTOMER read and add to their cart", async () => {
    await createDefaultDeliveryZone();
    const buyer = await createBuyer();
    const { product, size } = await createPurchasableProduct(1_000);

    const addResponse = await request(testApp)
      .post("/api/cart/items")
      .set("Authorization", authHeaderFor(buyer.id))
      .send({ productId: product.id, sizeId: size.id, qty: 1 });
    expect(addResponse.status).toBe(200);

    const getResponse = await request(testApp)
      .get("/api/cart")
      .set("Authorization", authHeaderFor(buyer.id));
    expect(getResponse.status).toBe(200);
  });

  it("rejects a BRAND_OWNER from reading or adding to a cart", async () => {
    const owner = await createUserWithRole(UserRole.BRAND_OWNER);
    const { product, size } = await createPurchasableProduct(1_000);

    const getResponse = await request(testApp)
      .get("/api/cart")
      .set("Authorization", authHeaderFor(owner.id, UserRole.BRAND_OWNER));
    expect(getResponse.status).toBe(403);

    const addResponse = await request(testApp)
      .post("/api/cart/items")
      .set("Authorization", authHeaderFor(owner.id, UserRole.BRAND_OWNER))
      .send({ productId: product.id, sizeId: size.id, qty: 1 });
    expect(addResponse.status).toBe(403);
  });

  it("rejects an ADMIN from adding to a cart", async () => {
    const admin = await createUserWithRole(UserRole.ADMIN);
    const { product, size } = await createPurchasableProduct(1_000);

    const response = await request(testApp)
      .post("/api/cart/items")
      .set("Authorization", authHeaderFor(admin.id, UserRole.ADMIN))
      .send({ productId: product.id, sizeId: size.id, qty: 1 });
    expect(response.status).toBe(403);
  });
});

const REGIONAL_DELIVERY_FEE = 250;
const REGIONAL_FREE_DELIVERY_THRESHOLD = 3000;
const DEFAULT_DELIVERY_FEE = 100;
const UNKNOWN_LOCATION_ID = "00000000-0000-4000-8000-000000000009";

const createRegionalZone = () =>
  prisma.deliveryZone.create({
    data: {
      name: "Regional Zone",
      standardDeliveryFee: REGIONAL_DELIVERY_FEE,
      freeDeliveryThreshold: REGIONAL_FREE_DELIVERY_THRESHOLD,
      codHandlingFee: 0,
    },
  });

const addToCart = (userId: string, productId: string, sizeId: string) =>
  request(testApp)
    .post("/api/cart/items")
    .set("Authorization", authHeaderFor(userId))
    .send({ productId, sizeId, qty: 1 });

const setCartLocation = (userId: string, locationId: string) =>
  request(testApp)
    .patch("/api/cart/location")
    .set("Authorization", authHeaderFor(userId))
    .send({ locationId });

describe("PATCH /api/cart/location", () => {
  it("saves a municipality and shows its label as the cart city", async () => {
    await createDefaultDeliveryZone();
    const buyer = await createBuyer();
    const lalitpur = await findSeededMunicipality("Lalitpur", "Lalitpur");

    const response = await setCartLocation(buyer.id, lalitpur.id);

    expect(response.status).toBe(200);
    expect(response.body.data).toMatchObject({
      locationId: lalitpur.id,
      city: "Lalitpur, Lalitpur",
    });
    const cart = await prisma.cart.findFirstOrThrow({ where: { userId: buyer.id } });
    expect(cart).toMatchObject({ locationId: lalitpur.id, city: "Lalitpur, Lalitpur" });
  });

  it("rejects a place that isn't a municipality or area and keeps the cart unchanged", async () => {
    await createDefaultDeliveryZone();
    const buyer = await createBuyer();
    const district = await findSeededDistrict("Lalitpur");

    const response = await setCartLocation(buyer.id, district.id);

    expect(response.status).toBe(422);
    expect(response.body.code).toBe("LOCATION_NOT_SELECTABLE");
    const cart = await prisma.cart.findFirst({ where: { userId: buyer.id } });
    expect(cart?.locationId ?? null).toBeNull();
  });

  it("rejects a place that doesn't exist", async () => {
    await createDefaultDeliveryZone();
    const buyer = await createBuyer();

    const response = await setCartLocation(buyer.id, UNKNOWN_LOCATION_ID);

    expect(response.status).toBe(422);
    expect(response.body.code).toBe("LOCATION_NOT_SELECTABLE");
  });
});

describe("GET /api/cart — delivery fee by location", () => {
  it("uses the default zone while the cart has no location", async () => {
    await createDefaultDeliveryZone();
    const buyer = await createBuyer();
    const { product, size } = await createPurchasableProduct(1_000);
    await addToCart(buyer.id, product.id, size.id);

    const response = await request(testApp)
      .get("/api/cart")
      .set("Authorization", authHeaderFor(buyer.id));

    expect(response.body.data).toMatchObject({
      deliveryFee: DEFAULT_DELIVERY_FEE,
      locationId: null,
      city: null,
    });
  });

  it("uses the zone that prices the cart's municipality", async () => {
    await createDefaultDeliveryZone();
    const regionalZone = await createRegionalZone();
    const lalitpur = await findSeededMunicipality("Lalitpur", "Lalitpur");
    await priceLocationsInZone(regionalZone.id, [lalitpur.id]);
    const buyer = await createBuyer();
    const { product, size } = await createPurchasableProduct(1_000);
    await addToCart(buyer.id, product.id, size.id);

    const response = await setCartLocation(buyer.id, lalitpur.id);

    expect(response.body.data.deliveryFee).toBe(REGIONAL_DELIVERY_FEE);
  });

  it("applies a district's zone to an area under one of its municipalities", async () => {
    await createDefaultDeliveryZone();
    const regionalZone = await createRegionalZone();
    const district = await findSeededDistrict("Lalitpur");
    await priceLocationsInZone(regionalZone.id, [district.id]);
    const lalitpur = await findSeededMunicipality("Lalitpur", "Lalitpur");
    const area = await createArea(lalitpur.id, "Jhamsikhel Test Area");
    const buyer = await createBuyer();
    const { product, size } = await createPurchasableProduct(1_000);
    await addToCart(buyer.id, product.id, size.id);

    const response = await setCartLocation(buyer.id, area.id);

    expect(response.body.data.deliveryFee).toBe(REGIONAL_DELIVERY_FEE);
  });

  it("keeps the default zone for a place no zone prices", async () => {
    await createDefaultDeliveryZone();
    const regionalZone = await createRegionalZone();
    const lalitpur = await findSeededMunicipality("Lalitpur", "Lalitpur");
    await priceLocationsInZone(regionalZone.id, [lalitpur.id]);
    const pokhara = await findSeededMunicipality("Pokhara", "Kaski");
    const buyer = await createBuyer();
    const { product, size } = await createPurchasableProduct(1_000);
    await addToCart(buyer.id, product.id, size.id);

    const response = await setCartLocation(buyer.id, pokhara.id);

    expect(response.body.data.deliveryFee).toBe(DEFAULT_DELIVERY_FEE);
  });

  it("waives the fee on an empty bag", async () => {
    await createDefaultDeliveryZone();
    const buyer = await createBuyer();
    const lalitpur = await findSeededMunicipality("Lalitpur", "Lalitpur");

    const response = await setCartLocation(buyer.id, lalitpur.id);

    expect(response.body.data.deliveryFee).toBe(0);
  });
});

describe("GET /api/cart — brand-funded discounts", () => {
  it("shows the full price when the product has no active discount", async () => {
    await createDefaultDeliveryZone();
    const buyer = await createBuyer();
    const { product, size } = await createPurchasableProduct(2_000);

    await request(testApp)
      .post("/api/cart/items")
      .set("Authorization", authHeaderFor(buyer.id))
      .send({ productId: product.id, sizeId: size.id, qty: 1 });

    const response = await request(testApp)
      .get("/api/cart")
      .set("Authorization", authHeaderFor(buyer.id));

    expect(response.status).toBe(200);
    const item = response.body.data.items[0];
    expect(item.unitPrice).toBe(2_000);
    expect(item.listUnitPrice).toBe(2_000);
    expect(item.discountPercent).toBeNull();
    expect(response.body.data.subtotal).toBe(2_000);
  });

  it("shows the discounted price and rolls it into the subtotal", async () => {
    await createDefaultDeliveryZone();
    const buyer = await createBuyer();
    const { product, size } = await createPurchasableProduct(2_000);
    const admin = await prisma.user.create({
      data: {
        email: `${randomUUID()}@outfiqe.test`,
        name: "Admin",
        handle: `admin-${randomUUID().slice(0, 8)}`,
        phone: uniquePhone(),
        passwordHash: "not-used-in-tests",
        role: UserRole.ADMIN,
      },
    });
    await prisma.productDiscount.create({
      data: {
        productId: product.id,
        createdById: admin.id,
        discountType: DiscountType.PERCENT,
        percentBasisPoints: 2_500,
        startsAt: new Date(Date.now() - 1000),
        endsAt: null,
      },
    });

    await request(testApp)
      .post("/api/cart/items")
      .set("Authorization", authHeaderFor(buyer.id))
      .send({ productId: product.id, sizeId: size.id, qty: 2 });

    const response = await request(testApp)
      .get("/api/cart")
      .set("Authorization", authHeaderFor(buyer.id));

    expect(response.status).toBe(200);
    const item = response.body.data.items[0];
    expect(item.unitPrice).toBe(1_500);
    expect(item.listUnitPrice).toBe(2_000);
    expect(item.discountPercent).toBe(25);
    expect(response.body.data.subtotal).toBe(3_000);
  });
});

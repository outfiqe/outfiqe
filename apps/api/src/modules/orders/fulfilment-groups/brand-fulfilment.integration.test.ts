import { randomUUID } from "node:crypto";

import request from "supertest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { HTTP_STATUS } from "#constants/http.constants.js";
import { prisma } from "#db/prisma.js";
import {
  BrandActivityAction,
  BrandPayoutStatus,
  BrandRole,
  FulfilmentStatus,
  OrderFulfilmentSummary,
  PaymentMethod,
  PlatformFeeType,
  ProductStatus,
  UserRole,
} from "#generated/prisma/enums.js";
import { generateTokenpair } from "#lib/generate-token-pair.utils.js";
import { brandActivityRepository } from "#modules/brand-activity/brand-activity.repository.js";
import { redis } from "#redis/redis.client.js";
import { createAdminSession } from "#test/integration/auth-helpers.js";
import {
  createDefaultPickupLocation,
  turnIntoEarlierBrandShippedOrder,
} from "#test/integration/hub-fixtures.js";
import { checkoutReadyLocationId } from "#test/integration/location-fixtures.js";
import { createDefaultDeliveryZone } from "#test/integration/order-fixtures.js";
import { ensureProductType } from "#test/integration/product-fixtures.js";
import { testApp } from "#test/integration/test-app.js";
import { uniquePhone } from "#test/integration/unique-values.js";

beforeEach(async () => {
  await redis.flushdb();
});

const authHeaderFor = (userId: string, role: UserRole) => {
  const { accessToken } = generateTokenpair({ sub: userId, role });
  return `Bearer ${accessToken}`;
};

const createUser = async (role: UserRole) => {
  const suffix = randomUUID().slice(0, 8);
  return prisma.user.create({
    data: {
      email: `bf-${suffix}@outfiqe.test`,
      name: role === UserRole.CUSTOMER ? "Buyer Person" : "Brand Person",
      handle: `bf-${suffix}`,
      phone: uniquePhone(),
      passwordHash: "not-used-in-tests",
      role,
    },
  });
};

const createBrandWithOwner = async () => {
  const brand = await prisma.brand.create({
    data: {
      name: `Fulfilment Brand ${randomUUID().slice(0, 6)}`,
      contactName: "Brand Contact",
      email: `${randomUUID()}@brand.outfiqe.test`,
      phone: uniquePhone(),
      instagram: `@${randomUUID().slice(0, 8)}`,
    },
  });
  const owner = await createUser(UserRole.BRAND_OWNER);
  await prisma.brandMembership.create({
    data: { userId: owner.id, brandId: brand.id, role: BrandRole.OWNER },
  });
  await createDefaultPickupLocation(brand.id, await checkoutReadyLocationId());
  return { brand, owner };
};

const createProduct = async (brandId: string, price: number) => {
  const product = await prisma.product.create({
    data: {
      brandId,
      name: "Fulfilment Jacket",
      price,
      productTypeId: await ensureProductType(),
      status: ProductStatus.APPROVED,
    },
  });
  const size = await prisma.productSize.create({
    data: { productId: product.id, label: "M", stock: 10 },
  });
  return { product, size };
};

const seedCommerceConfig = async (adminId: string) => {
  await prisma.platformCommissionRule.create({
    data: {
      isActive: true,
      updatedById: adminId,
      tiers: {
        create: [
          {
            minPrice: 0,
            maxPrice: null,
            feeType: PlatformFeeType.PERCENT,
            ratePercentBasisPoints: 1000,
            sortOrder: 0,
          },
        ],
      },
    },
  });
  await createDefaultDeliveryZone();
};

const checkoutBuyNow = async (buyerId: string, productId: string, sizeId: string) => {
  const response = await request(testApp)
    .post("/api/orders/checkout")
    .set("Authorization", authHeaderFor(buyerId, UserRole.CUSTOMER))
    .send({
      fullName: "Buyer Person",
      phone: "9812345678",
      address: "42 Delivery Road",
      locationId: await checkoutReadyLocationId(),
      landmark: "Near the temple",
      paymentMethod: PaymentMethod.COD,
      buyNow: { productId, sizeId, qty: 2 },
    });
  expect(response.status).toBe(HTTP_STATUS.CREATED);
  const orderId: string = response.body.data.id;
  await turnIntoEarlierBrandShippedOrder(orderId);
  return orderId;
};

const groupFor = (orderId: string, brandId: string) =>
  prisma.orderFulfilmentGroup.findFirstOrThrow({ where: { orderId, brandId } });

const getGroups = (ownerId: string, query: Record<string, string> = {}) =>
  request(testApp)
    .get("/api/orders/brand/fulfilment-groups")
    .query(query)
    .set("Authorization", authHeaderFor(ownerId, UserRole.BRAND_OWNER));

const getGroup = (ownerId: string, groupId: string) =>
  request(testApp)
    .get(`/api/orders/brand/fulfilment-groups/${groupId}`)
    .set("Authorization", authHeaderFor(ownerId, UserRole.BRAND_OWNER));

const patchGroup = (ownerId: string, groupId: string, body: Record<string, unknown>) =>
  request(testApp)
    .patch(`/api/orders/brand/fulfilment-groups/${groupId}`)
    .set("Authorization", authHeaderFor(ownerId, UserRole.BRAND_OWNER))
    .send(body);

describe("GET /api/orders/brand/fulfilment-groups", () => {
  it("returns only the caller brand's groups and honours the status filter", async () => {
    const { userId: adminId } = await createAdminSession();
    await seedCommerceConfig(adminId);
    const { brand, owner } = await createBrandWithOwner();
    const { brand: otherBrand } = await createBrandWithOwner();
    const mine = await createProduct(brand.id, 1000);
    const theirs = await createProduct(otherBrand.id, 1000);
    const buyer = await createUser(UserRole.CUSTOMER);

    await checkoutBuyNow(buyer.id, mine.product.id, mine.size.id);
    const buyerTwo = await createUser(UserRole.CUSTOMER);
    await checkoutBuyNow(buyerTwo.id, theirs.product.id, theirs.size.id);

    const all = await getGroups(owner.id);
    expect(all.status).toBe(HTTP_STATUS.OK);
    expect(all.body.data.items).toHaveLength(1);
    expect(all.body.data.items[0]).toMatchObject({
      status: FulfilmentStatus.PLACED,
      itemCount: 1,
      totalQty: 2,
      shipToCity: "Kathmandu",
    });

    const shipped = await getGroups(owner.id, { status: FulfilmentStatus.SHIPPED });
    expect(shipped.body.data.items).toHaveLength(0);
  });

  it("finds a shipment by product name or order number, and never another brand's", async () => {
    const { userId: adminId } = await createAdminSession();
    await seedCommerceConfig(adminId);
    const { brand, owner } = await createBrandWithOwner();
    const { brand: otherBrand } = await createBrandWithOwner();
    const mine = await createProduct(brand.id, 1000);
    const theirs = await createProduct(otherBrand.id, 1000);
    const buyer = await createUser(UserRole.CUSTOMER);
    await checkoutBuyNow(buyer.id, mine.product.id, mine.size.id);
    const buyerTwo = await createUser(UserRole.CUSTOMER);
    await checkoutBuyNow(buyerTwo.id, theirs.product.id, theirs.size.id);

    await prisma.product.update({
      where: { id: theirs.product.id },
      data: { name: "Another Brand Saree" },
    });

    const all = await getGroups(owner.id);
    const { orderId } = all.body.data.items[0];

    const byName = await getGroups(owner.id, { search: mine.product.name.toUpperCase() });
    const byOrderNumber = await getGroups(owner.id, { search: orderId.slice(0, 8) });
    const byOtherBrand = await getGroups(owner.id, { search: "Another Brand Saree" });
    const noMatch = await getGroups(owner.id, { search: "nothing like this" });

    expect(byName.body.data.items).toHaveLength(1);
    expect(byOrderNumber.body.data.items).toHaveLength(1);
    expect(noMatch.body.data.items).toHaveLength(0);
    expect(byOtherBrand.body.data.items).toHaveLength(0);
  });

  it("403s for a signed-in user whose role is not brand owner", async () => {
    const buyer = await createUser(UserRole.CUSTOMER);
    const response = await request(testApp)
      .get("/api/orders/brand/fulfilment-groups")
      .set("Authorization", authHeaderFor(buyer.id, UserRole.CUSTOMER));
    expect(response.status).toBe(HTTP_STATUS.FORBIDDEN);
  });

  it("returns an empty page for a brand with no shipments at all", async () => {
    const { owner } = await createBrandWithOwner();
    const response = await getGroups(owner.id);
    expect(response.status).toBe(HTTP_STATUS.OK);
    expect(response.body.data).toMatchObject({ items: [], nextCursor: null });
  });

  it("keysets through every group exactly once across page boundaries", async () => {
    const { userId: adminId } = await createAdminSession();
    await seedCommerceConfig(adminId);
    const { brand, owner } = await createBrandWithOwner();
    const { product, size } = await createProduct(brand.id, 1000);
    const buyer = await createUser(UserRole.CUSTOMER);

    const orderIds: string[] = [];
    for (let index = 0; index < 3; index += 1) {
      orderIds.push(await checkoutBuyNow(buyer.id, product.id, size.id));
    }
    const groupIds = await Promise.all(
      orderIds.map(async (orderId) => (await groupFor(orderId, brand.id)).id),
    );

    const single = await getGroups(owner.id, { limit: "1" });
    expect(single.status).toBe(HTTP_STATUS.OK);
    expect(single.body.data.items).toHaveLength(1);
    expect(single.body.data.nextCursor).not.toBeNull();

    const seenGroupIds: string[] = [];
    let cursor: string | undefined = undefined;
    let lastNextCursor: string | null = null;
    for (let page = 0; page < groupIds.length; page += 1) {
      const response: request.Response = await getGroups(
        owner.id,
        cursor ? { limit: "1", cursor } : { limit: "1" },
      );
      expect(response.status).toBe(HTTP_STATUS.OK);
      expect(response.body.data.items).toHaveLength(1);
      seenGroupIds.push(response.body.data.items[0].id);
      lastNextCursor = response.body.data.nextCursor;
      cursor = lastNextCursor ?? undefined;
    }

    expect(lastNextCursor).toBeNull();
    expect(new Set(seenGroupIds).size).toBe(groupIds.length);
    expect(seenGroupIds.sort()).toEqual([...groupIds].sort());

    const wholePage = await getGroups(owner.id, { limit: "10" });
    expect(wholePage.body.data.items).toHaveLength(groupIds.length);
    expect(wholePage.body.data.nextCursor).toBeNull();
  });
});

describe("GET /api/orders/brand/fulfilment-groups/:groupId", () => {
  it("returns the brand-safe detail: own items, ship-to contact and this brand's payout", async () => {
    const { userId: adminId } = await createAdminSession();
    await seedCommerceConfig(adminId);
    const { brand, owner } = await createBrandWithOwner();
    const { product, size } = await createProduct(brand.id, 1000);
    const buyer = await createUser(UserRole.CUSTOMER);
    const orderId = await checkoutBuyNow(buyer.id, product.id, size.id);
    const group = await groupFor(orderId, brand.id);

    const response = await getGroup(owner.id, group.id);

    expect(response.status).toBe(HTTP_STATUS.OK);
    const detail = response.body.data;
    expect(detail.items).toHaveLength(1);
    expect(detail.items[0]).toMatchObject({
      qty: 2,
      refundedQty: 0,
      unitPrice: 1000,
      listUnitPrice: 1000,
    });
    expect(detail.canReportUnavailable).toBe(true);
    expect(detail.shipTo).toMatchObject({
      fullName: "Buyer Person",
      phone: "9812345678",
      address: "42 Delivery Road",
      city: "Kathmandu",
      landmark: "Near the temple",
    });
    expect(detail.payout).toMatchObject({ grossAmount: 2000, platformFee: 200, netAmount: 1800 });
    expect(detail.orderFulfilmentSummary).toBe(OrderFulfilmentSummary.UNFULFILLED);
  });

  it("leaves voided payouts out of the shipment's payout totals", async () => {
    const { userId: adminId } = await createAdminSession();
    await seedCommerceConfig(adminId);
    const { brand, owner } = await createBrandWithOwner();
    const { product, size } = await createProduct(brand.id, 1000);
    const buyer = await createUser(UserRole.CUSTOMER);
    const orderId = await checkoutBuyNow(buyer.id, product.id, size.id);
    const group = await groupFor(orderId, brand.id);
    await prisma.brandPayout.updateMany({
      where: { orderItem: { orderId } },
      data: { status: BrandPayoutStatus.VOIDED },
    });

    const response = await getGroup(owner.id, group.id);

    expect(response.status).toBe(HTTP_STATUS.OK);
    const { payout } = response.body.data;
    expect(payout.lines).toHaveLength(1);
    expect(payout.lines[0]).toMatchObject({ status: BrandPayoutStatus.VOIDED });
    expect(payout).toMatchObject({ grossAmount: 0, platformFee: 0, gatewayFee: 0, netAmount: 0 });
  });

  it("404s for another brand's group and for an unknown id", async () => {
    const { userId: adminId } = await createAdminSession();
    await seedCommerceConfig(adminId);
    const { brand, owner } = await createBrandWithOwner();
    const { owner: otherOwner } = await createBrandWithOwner();
    const { product, size } = await createProduct(brand.id, 1000);
    const buyer = await createUser(UserRole.CUSTOMER);
    const orderId = await checkoutBuyNow(buyer.id, product.id, size.id);
    const group = await groupFor(orderId, brand.id);

    expect((await getGroup(otherOwner.id, group.id)).status).toBe(HTTP_STATUS.NOT_FOUND);
    expect((await getGroup(owner.id, randomUUID())).status).toBe(HTTP_STATUS.NOT_FOUND);
  });
});

describe("PATCH /api/orders/brand/fulfilment-groups/:groupId", () => {
  it("walks a group PLACED -> PACKED -> SHIPPED -> DELIVERED and rolls the order up", async () => {
    const { userId: adminId } = await createAdminSession();
    await seedCommerceConfig(adminId);
    const { brand, owner } = await createBrandWithOwner();
    const { product, size } = await createProduct(brand.id, 1000);
    const buyer = await createUser(UserRole.CUSTOMER);
    const orderId = await checkoutBuyNow(buyer.id, product.id, size.id);
    const group = await groupFor(orderId, brand.id);

    expect((await patchGroup(owner.id, group.id, { status: FulfilmentStatus.PACKED })).status).toBe(
      HTTP_STATUS.OK,
    );

    const noTracking = await patchGroup(owner.id, group.id, { status: FulfilmentStatus.SHIPPED });
    expect(noTracking.status).toBe(HTTP_STATUS.UNPROCESSABLE_ENTITY);

    const shipped = await patchGroup(owner.id, group.id, {
      status: FulfilmentStatus.SHIPPED,
      carrier: "Pathao",
      trackingNumber: "PA-99881",
    });
    expect(shipped.status).toBe(HTTP_STATUS.OK);
    expect(shipped.body.data).toMatchObject({
      status: FulfilmentStatus.SHIPPED,
      carrier: "Pathao",
      trackingNumber: "PA-99881",
    });

    const orderAfterShip = await prisma.order.findUniqueOrThrow({ where: { id: orderId } });
    expect(orderAfterShip.fulfilmentSummary).toBe(OrderFulfilmentSummary.SHIPPED);
    expect(orderAfterShip.deliveredAt).toBeNull();

    expect(
      (await patchGroup(owner.id, group.id, { status: FulfilmentStatus.DELIVERED })).status,
    ).toBe(HTTP_STATUS.OK);
    const orderAfterDelivery = await prisma.order.findUniqueOrThrow({ where: { id: orderId } });
    expect(orderAfterDelivery.fulfilmentSummary).toBe(OrderFulfilmentSummary.FULFILLED);
    expect(orderAfterDelivery.fulfilmentStatus).toBe(FulfilmentStatus.DELIVERED);
    expect(orderAfterDelivery.deliveredAt).not.toBeNull();
  });

  it("stamps order.deliveredAt only once every shipment is delivered on a multi-brand order", async () => {
    const { userId: adminId } = await createAdminSession();
    await seedCommerceConfig(adminId);
    const { brand: brandA, owner: ownerA } = await createBrandWithOwner();
    const { brand: brandB, owner: ownerB } = await createBrandWithOwner();
    const a = await createProduct(brandA.id, 1000);
    const b = await createProduct(brandB.id, 1000);
    const buyer = await createUser(UserRole.CUSTOMER);

    const cart = await prisma.cart.create({ data: { userId: buyer.id } });
    await prisma.cartItem.createMany({
      data: [
        { cartId: cart.id, productId: a.product.id, sizeId: a.size.id, qty: 1 },
        { cartId: cart.id, productId: b.product.id, sizeId: b.size.id, qty: 1 },
      ],
    });
    const checkout = await request(testApp)
      .post("/api/orders/checkout")
      .set("Authorization", authHeaderFor(buyer.id, UserRole.CUSTOMER))
      .send({
        fullName: "Buyer Person",
        phone: "9812345678",
        address: "42 Delivery Road",
        locationId: await checkoutReadyLocationId(),
        paymentMethod: PaymentMethod.COD,
      });
    expect(checkout.status).toBe(HTTP_STATUS.CREATED);
    const orderId = checkout.body.data.id as string;
    await turnIntoEarlierBrandShippedOrder(orderId);

    const groupA = await groupFor(orderId, brandA.id);
    const groupB = await groupFor(orderId, brandB.id);

    const deliver = async (ownerId: string, groupId: string) => {
      await patchGroup(ownerId, groupId, { status: FulfilmentStatus.PACKED });
      await patchGroup(ownerId, groupId, {
        status: FulfilmentStatus.SHIPPED,
        carrier: "Pathao",
        trackingNumber: `PA-${groupId.slice(0, 6)}`,
      });
      await patchGroup(ownerId, groupId, { status: FulfilmentStatus.DELIVERED });
    };

    await deliver(ownerA.id, groupA.id);
    const afterFirst = await prisma.order.findUniqueOrThrow({ where: { id: orderId } });
    expect(afterFirst.fulfilmentSummary).toBe(OrderFulfilmentSummary.PARTIALLY_SHIPPED);
    expect(afterFirst.deliveredAt).toBeNull();

    await deliver(ownerB.id, groupB.id);
    const afterBoth = await prisma.order.findUniqueOrThrow({ where: { id: orderId } });
    expect(afterBoth.fulfilmentSummary).toBe(OrderFulfilmentSummary.FULFILLED);
    expect(afterBoth.deliveredAt).not.toBeNull();
  });

  it("rejects skipping a step and rejects touching another brand's group", async () => {
    const { userId: adminId } = await createAdminSession();
    await seedCommerceConfig(adminId);
    const { brand, owner } = await createBrandWithOwner();
    const { owner: otherOwner } = await createBrandWithOwner();
    const { product, size } = await createProduct(brand.id, 1000);
    const buyer = await createUser(UserRole.CUSTOMER);
    const orderId = await checkoutBuyNow(buyer.id, product.id, size.id);
    const group = await groupFor(orderId, brand.id);

    const skip = await patchGroup(owner.id, group.id, {
      status: FulfilmentStatus.SHIPPED,
      carrier: "Pathao",
      trackingNumber: "PA-1",
    });
    expect(skip.status).toBe(HTTP_STATUS.CONFLICT);

    const foreign = await patchGroup(otherOwner.id, group.id, { status: FulfilmentStatus.PACKED });
    expect(foreign.status).toBe(HTTP_STATUS.NOT_FOUND);
  });

  it("rejects advancing a group that already has a pending cancellation request", async () => {
    const { userId: adminId } = await createAdminSession();
    await seedCommerceConfig(adminId);
    const { brand, owner } = await createBrandWithOwner();
    const { product, size } = await createProduct(brand.id, 1000);
    const buyer = await createUser(UserRole.CUSTOMER);
    const orderId = await checkoutBuyNow(buyer.id, product.id, size.id);
    const group = await groupFor(orderId, brand.id);

    expect((await patchGroup(owner.id, group.id, { status: FulfilmentStatus.PACKED })).status).toBe(
      HTTP_STATUS.OK,
    );

    const cancellationRequest = await request(testApp)
      .post(`/api/orders/brand/fulfilment-groups/${group.id}/request-cancellation`)
      .set("Authorization", authHeaderFor(owner.id, UserRole.BRAND_OWNER))
      .send({ reason: "Ran out of stock before packing" });
    expect(cancellationRequest.status).toBe(HTTP_STATUS.OK);

    const advanceAfterRequest = await patchGroup(owner.id, group.id, {
      status: FulfilmentStatus.SHIPPED,
      carrier: "Pathao",
      trackingNumber: "PA-2",
    });
    expect(advanceAfterRequest.status).toBe(HTTP_STATUS.CONFLICT);

    const stillPacked = await prisma.orderFulfilmentGroup.findUniqueOrThrow({
      where: { id: group.id },
    });
    expect(stillPacked.status).toBe(FulfilmentStatus.PACKED);
    expect(stillPacked.cancellationRequestedAt).not.toBeNull();
  });
});

describe("POST /api/orders/brand/fulfilment-groups/:groupId/request-cancellation", () => {
  const requestCancellation = (ownerId: string, groupId: string, reason: string) =>
    request(testApp)
      .post(`/api/orders/brand/fulfilment-groups/${groupId}/request-cancellation`)
      .set("Authorization", authHeaderFor(ownerId, UserRole.BRAND_OWNER))
      .send({ reason });

  it("flags the group once and rejects a second request", async () => {
    const { userId: adminId } = await createAdminSession();
    await seedCommerceConfig(adminId);
    const { brand, owner } = await createBrandWithOwner();
    const { product, size } = await createProduct(brand.id, 1000);
    const buyer = await createUser(UserRole.CUSTOMER);
    const orderId = await checkoutBuyNow(buyer.id, product.id, size.id);
    const group = await groupFor(orderId, brand.id);

    const first = await requestCancellation(owner.id, group.id, "Out of stock after all");
    expect(first.status).toBe(HTTP_STATUS.OK);

    const flagged = await prisma.orderFulfilmentGroup.findUniqueOrThrow({
      where: { id: group.id },
    });
    expect(flagged.cancellationRequestedAt).not.toBeNull();
    expect(flagged.cancellationReason).toBe("Out of stock after all");

    const second = await requestCancellation(owner.id, group.id, "Still out of stock");
    expect(second.status).toBe(HTTP_STATUS.CONFLICT);
  });
});

describe("brand activity for shipments", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  const createOwnGroup = async () => {
    const { userId: adminId } = await createAdminSession();
    await seedCommerceConfig(adminId);
    const { brand, owner } = await createBrandWithOwner();
    const { product, size } = await createProduct(brand.id, 1000);
    const buyer = await createUser(UserRole.CUSTOMER);
    const orderId = await checkoutBuyNow(buyer.id, product.id, size.id);
    return { brand, owner, group: await groupFor(orderId, brand.id) };
  };

  const findEntries = (brandId: string, action: BrandActivityAction) =>
    prisma.brandActivityLog.findMany({ where: { brandId, action } });

  it("records each status move with the group id and the old and new status", async () => {
    const { brand, owner, group } = await createOwnGroup();

    await patchGroup(owner.id, group.id, { status: FulfilmentStatus.PACKED });

    const [entry] = await findEntries(brand.id, BrandActivityAction.ORDER_ADVANCED);
    expect(entry).toMatchObject({
      actorUserId: owner.id,
      targetId: group.id,
      changes: { status: { from: FulfilmentStatus.PLACED, to: FulfilmentStatus.PACKED } },
    });
  });

  it("records nothing and keeps the status when the move is refused", async () => {
    const { brand, owner, group } = await createOwnGroup();

    const response = await patchGroup(owner.id, group.id, { status: FulfilmentStatus.DELIVERED });

    expect(response.status).toBe(HTTP_STATUS.CONFLICT);
    expect(await findEntries(brand.id, BrandActivityAction.ORDER_ADVANCED)).toEqual([]);
  });

  it("keeps the status when the entry cannot be written", async () => {
    const { owner, group } = await createOwnGroup();
    vi.spyOn(brandActivityRepository, "insert").mockRejectedValueOnce(new Error("log unavailable"));

    const response = await patchGroup(owner.id, group.id, { status: FulfilmentStatus.PACKED });

    expect(response.status).toBe(HTTP_STATUS.INTERNAL_SERVER_ERROR);
    const stored = await prisma.orderFulfilmentGroup.findUniqueOrThrow({ where: { id: group.id } });
    expect(stored.status).toBe(FulfilmentStatus.PLACED);
  });

  it("records a cancellation request without the reason text or buyer details", async () => {
    const { brand, owner, group } = await createOwnGroup();

    await request(testApp)
      .post(`/api/orders/brand/fulfilment-groups/${group.id}/request-cancellation`)
      .set("Authorization", authHeaderFor(owner.id, UserRole.BRAND_OWNER))
      .send({ reason: "Buyer Person asked us to stop" });

    const [entry] = await findEntries(brand.id, BrandActivityAction.ORDER_CANCELLATION_REQUESTED);
    expect(entry).toMatchObject({
      targetId: group.id,
      changes: { cancellationRequested: { from: false, to: true } },
    });
    expect(JSON.stringify(entry?.changes)).not.toContain("Buyer Person");
  });

  it("leaves the group unflagged when the cancellation entry cannot be written", async () => {
    const { owner, group } = await createOwnGroup();
    vi.spyOn(brandActivityRepository, "insert").mockRejectedValueOnce(new Error("log unavailable"));

    const response = await request(testApp)
      .post(`/api/orders/brand/fulfilment-groups/${group.id}/request-cancellation`)
      .set("Authorization", authHeaderFor(owner.id, UserRole.BRAND_OWNER))
      .send({ reason: "Out of stock" });

    expect(response.status).toBe(HTTP_STATUS.INTERNAL_SERVER_ERROR);
    const stored = await prisma.orderFulfilmentGroup.findUniqueOrThrow({ where: { id: group.id } });
    expect(stored.cancellationRequestedAt).toBeNull();
  });
});

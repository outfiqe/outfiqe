import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";

import { prisma } from "#db/prisma.js";
import {
  BrandActivityOutcome,
  MembershipStatus,
  PaymentMethod,
  UserRole,
} from "#generated/prisma/enums.js";
import { STAFF_OWN_BRAND_PURCHASE_ATTEMPT } from "#modules/brand-activity/brand-activity.constants.js";
import { cartRepository } from "#modules/cart/cart.repository.js";
import { redis } from "#redis/redis.client.js";
import { createAdminSession } from "#test/integration/auth-helpers.js";
import { addMembership, seedOrganization } from "#test/integration/crm-access-fixtures.js";
import { checkoutReadyLocationId } from "#test/integration/location-fixtures.js";
import {
  authHeaderFor,
  createActiveCommissionRule,
  createBuyer,
  createDefaultDeliveryZone,
  createPurchasableProduct,
} from "#test/integration/order-fixtures.js";
import {
  createOutfitProduct,
  createOutfitUser,
  seedOutfitSlotTypes,
  startBuildOrFail,
  turnOutfitBuilderOn,
  writeToBuild,
} from "#test/integration/outfit-fixtures.js";
import { testApp } from "#test/integration/test-app.js";

const FORBIDDEN_STATUS = 403;
const CREATED_STATUS = 201;
const OK_STATUS = 200;
const PRODUCT_PRICE = 1_000;
const PURCHASE_REFUSED_CODE = "STAFF_OWN_BRAND_PURCHASE";
const SWAP_REFUSED_CODE = "STAFF_OWN_BRAND_SWAP";

beforeEach(async () => {
  await redis.flushdb();
  await turnOutfitBuilderOn();
  await seedOutfitSlotTypes();
});

const setUpCheckout = async () => {
  const { userId: adminId } = await createAdminSession();
  await createActiveCommissionRule(adminId);
  await createDefaultDeliveryZone();
};

const joinBrandWorkspace = async (
  userId: string,
  brandId: string,
  status: MembershipStatus = MembershipStatus.ACTIVE,
) => {
  const { organization, memberRole } = await seedOrganization({ linkedBrandId: brandId });
  await addMembership(organization.id, userId, memberRole.id, status);
};

const joinPlainWorkspace = async (userId: string) => {
  const { organization, memberRole } = await seedOrganization();
  await addMembership(organization.id, userId, memberRole.id);
};

const checkoutBody = async (extra: Record<string, unknown>) => ({
  fullName: "Test Buyer",
  phone: "9800000000",
  address: "123 Test Street",
  locationId: await checkoutReadyLocationId(),
  paymentMethod: PaymentMethod.COD,
  ...extra,
});

const buyNow = async (userId: string, product: { id: string }, size: { id: string }) =>
  request(testApp)
    .post("/api/orders/checkout")
    .set("Authorization", authHeaderFor(userId, UserRole.CUSTOMER))
    .send(await checkoutBody({ buyNow: { productId: product.id, sizeId: size.id, qty: 1 } }));

const checkoutCart = async (userId: string) =>
  request(testApp)
    .post("/api/orders/checkout")
    .set("Authorization", authHeaderFor(userId, UserRole.CUSTOMER))
    .send(await checkoutBody({}));

const addToCart = (userId: string, product: { id: string }, size: { id: string }) =>
  request(testApp)
    .post("/api/cart/items")
    .set("Authorization", authHeaderFor(userId, UserRole.CUSTOMER))
    .send({ productId: product.id, sizeId: size.id, qty: 1 });

describe("brand staff buying from their own brand", () => {
  it("refuses a buy-now checkout of the brand they work for and logs the attempt", async () => {
    await setUpCheckout();
    const { brand, product, size } = await createPurchasableProduct(PRODUCT_PRICE);
    const staff = await createBuyer();
    await joinBrandWorkspace(staff.id, brand.id);

    const response = await buyNow(staff.id, product, size);

    expect(response.status).toBe(FORBIDDEN_STATUS);
    expect(response.body.code).toBe(PURCHASE_REFUSED_CODE);
    expect(await prisma.order.count({ where: { userId: staff.id } })).toBe(0);
    const loggedAttempts = await prisma.brandActivityLog.findMany({
      where: {
        brandId: brand.id,
        actorUserId: staff.id,
        outcome: BrandActivityOutcome.DENIED,
        attemptedPermission: STAFF_OWN_BRAND_PURCHASE_ATTEMPT,
      },
    });
    expect(loggedAttempts).toHaveLength(1);
  });

  it("lets them buy another brand", async () => {
    await setUpCheckout();
    const own = await createPurchasableProduct(PRODUCT_PRICE);
    const other = await createPurchasableProduct(PRODUCT_PRICE);
    const staff = await createBuyer();
    await joinBrandWorkspace(staff.id, own.brand.id);

    const response = await buyNow(staff.id, other.product, other.size);

    expect(response.status).toBe(CREATED_STATUS);
  });

  it("lets them buy the brand again once their membership is deactivated", async () => {
    await setUpCheckout();
    const { brand, product, size } = await createPurchasableProduct(PRODUCT_PRICE);
    const former = await createBuyer();
    await joinBrandWorkspace(former.id, brand.id, MembershipStatus.DEACTIVATED);

    const response = await buyNow(former.id, product, size);

    expect(response.status).toBe(CREATED_STATUS);
  });

  it("does not restrict a member of a workspace that is not a brand", async () => {
    await setUpCheckout();
    const { product, size } = await createPurchasableProduct(PRODUCT_PRICE);
    const member = await createBuyer();
    await joinPlainWorkspace(member.id);

    const response = await buyNow(member.id, product, size);

    expect(response.status).toBe(CREATED_STATUS);
  });

  it("refuses a mixed cart holding their own brand and creates no order", async () => {
    await setUpCheckout();
    const own = await createPurchasableProduct(PRODUCT_PRICE);
    const other = await createPurchasableProduct(PRODUCT_PRICE);
    const staff = await createBuyer();
    const { id: cartId } = await cartRepository.getOrCreateCart(staff.id);
    await cartRepository.upsertItem(cartId, other.product.id, other.size.id, 1);
    await cartRepository.upsertItem(cartId, own.product.id, own.size.id, 1);
    await joinBrandWorkspace(staff.id, own.brand.id);

    const response = await checkoutCart(staff.id);

    expect(response.status).toBe(FORBIDDEN_STATUS);
    expect(response.body.code).toBe(PURCHASE_REFUSED_CODE);
    expect(await prisma.order.count({ where: { userId: staff.id } })).toBe(0);
  });

  it("refuses adding their own brand to the bag but accepts another brand", async () => {
    const own = await createPurchasableProduct(PRODUCT_PRICE);
    const other = await createPurchasableProduct(PRODUCT_PRICE);
    const staff = await createBuyer();
    await joinBrandWorkspace(staff.id, own.brand.id);

    const refused = await addToCart(staff.id, own.product, own.size);
    const accepted = await addToCart(staff.id, other.product, other.size);

    expect(refused.status).toBe(FORBIDDEN_STATUS);
    expect(refused.body.code).toBe(PURCHASE_REFUSED_CODE);
    expect(accepted.status).toBe(OK_STATUS);
  });
});

describe("brand staff swapping items into a build", () => {
  const SLOT_PATH = (outfitId: string) => `/${outfitId}/slots/top/positions/0`;

  const startBuildWithShirt = async (staff: Awaited<ReturnType<typeof createOutfitUser>>) => {
    const outfitId = await startBuildOrFail(staff);
    const placedShirt = await createOutfitProduct("tops");
    await writeToBuild(staff, "put", SLOT_PATH(outfitId), 0, { productId: placedShirt.id });
    return outfitId;
  };

  it("refuses swapping in an item of the brand they work for", async () => {
    const staff = await createOutfitUser("Staff Sita");
    const ownShirt = await createOutfitProduct("tops");
    await joinBrandWorkspace(staff.id, ownShirt.brandId);
    const outfitId = await startBuildWithShirt(staff);

    const response = await writeToBuild(staff, "put", SLOT_PATH(outfitId), 1, {
      productId: ownShirt.id,
    });

    expect(response.status).toBe(FORBIDDEN_STATUS);
    expect(response.body.code).toBe(SWAP_REFUSED_CODE);
  });

  it("allows swapping in an item of another brand", async () => {
    const staff = await createOutfitUser("Staff Gita");
    const ownShirt = await createOutfitProduct("tops");
    await joinBrandWorkspace(staff.id, ownShirt.brandId);
    const outfitId = await startBuildWithShirt(staff);
    const otherShirt = await createOutfitProduct("tops");

    const response = await writeToBuild(staff, "put", SLOT_PATH(outfitId), 1, {
      productId: otherShirt.id,
    });

    expect(response.status).toBe(OK_STATUS);
  });
});

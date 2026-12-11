import { addDays } from "date-fns/addDays";
import request from "supertest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { HTTP_STATUS } from "#constants/http.constants.js";
import { prisma } from "#db/prisma.js";
import {
  AccountStatus,
  BrandRole,
  PaymentMethod,
  PolicyDocumentType,
  UserRole,
} from "#generated/prisma/enums.js";
import { redis } from "#redis/redis.client.js";
import { createAdminSession } from "#test/integration/auth-helpers.js";
import {
  approveCurrentSubmission,
  saveVerification,
  setSellingEnforcement,
} from "#test/integration/brand-compliance-fixtures.js";
import { checkoutReadyLocationId } from "#test/integration/location-fixtures.js";
import {
  authHeaderFor,
  createActiveCommissionRule,
  createBuyer,
  createDefaultDeliveryZone,
  createPurchasableProduct,
} from "#test/integration/order-fixtures.js";
import {
  createSignedInBrandMember,
  publishPolicyVersion,
} from "#test/integration/policy-fixtures.js";
import { testApp } from "#test/integration/test-app.js";

import { sellingHoldService } from "./selling-hold.service.js";

beforeEach(async () => {
  await redis.flushdb();
});

afterEach(() => {
  vi.useRealTimers();
});

const prepareSellingBrand = async () => {
  const admin = await createAdminSession();
  await createActiveCommissionRule(admin.userId);
  await createDefaultDeliveryZone();
  const { brand, product, size } = await createPurchasableProduct(1000);
  const owner = await createSignedInBrandMember(BrandRole.OWNER, brand.id);
  const agreement = await publishPolicyVersion(PolicyDocumentType.SELLER_AGREEMENT);
  return { admin, owner, brand, product, size, agreement };
};

type SellingBrand = Awaited<ReturnType<typeof prepareSellingBrand>>;

const acceptAgreement = (authHeader: string, versionId: string) =>
  request(testApp)
    .post("/api/policies/me/acceptances")
    .set("Authorization", authHeader)
    .send({ versionIds: [versionId], signatoryName: "Example Person", signatoryRole: "Director" });

const verifyBrand = async ({ admin, owner, brand }: SellingBrand) => {
  await saveVerification(owner.authHeader);
  await approveCurrentSubmission(admin.authHeader, brand.id);
};

const clearBrand = async (selling: SellingBrand) => {
  await verifyBrand(selling);
  await acceptAgreement(selling.owner.authHeader, selling.agreement.id);
};

const isHeld = async (brandId: string): Promise<boolean> => {
  const brand = await prisma.brand.findUniqueOrThrow({ where: { id: brandId } });
  return brand.sellingHeldAt !== null;
};

const readStorefront = async (productId: string) => {
  const detail = await request(testApp).get(`/api/products/${productId}`);
  const list = await request(testApp).get("/api/products");
  const listedIds: string[] = list.body.data.products.map(({ id }: { id: string }) => id);
  return { detailStatus: detail.status, isListed: listedIds.includes(productId) };
};

const checkoutAs = async (buyerId: string, body: Record<string, unknown>) =>
  request(testApp)
    .post("/api/orders/checkout")
    .set("Authorization", authHeaderFor(buyerId, UserRole.CUSTOMER))
    .send({
      fullName: "Test Buyer",
      phone: "9800000000",
      address: "123 Test Street",
      locationId: await checkoutReadyLocationId(),
      paymentMethod: PaymentMethod.COD,
      ...body,
    });

const buyNow = async ({ product, size }: SellingBrand) => {
  const buyer = await createBuyer();
  return checkoutAs(buyer.id, { buyNow: { productId: product.id, sizeId: size.id, qty: 1 } });
};

const checkoutCart = async ({ product, size }: SellingBrand) => {
  const buyer = await createBuyer();
  await prisma.cart.create({
    data: {
      userId: buyer.id,
      items: { create: { productId: product.id, sizeId: size.id, qty: 1 } },
    },
  });
  return checkoutAs(buyer.id, {});
};

describe("brand selling requirements", () => {
  it("holds nothing while the requirements are off", async () => {
    const selling = await prepareSellingBrand();
    await sellingHoldService.recompute();

    const storefront = await readStorefront(selling.product.id);
    const purchase = await buyNow(selling);

    expect(await isHeld(selling.brand.id)).toBe(false);
    expect(storefront).toEqual({ detailStatus: HTTP_STATUS.OK, isListed: true });
    expect(purchase.status).toBe(HTTP_STATUS.CREATED);
  });

  it("hides and refuses to sell an unverified brand until it is verified and has accepted", async () => {
    const selling = await prepareSellingBrand();
    await setSellingEnforcement(selling.admin.authHeader, true);

    const heldStorefront = await readStorefront(selling.product.id);
    const heldBuyNow = await buyNow(selling);
    const heldCart = await checkoutCart(selling);
    await verifyBrand(selling);
    const isHeldWithoutAgreement = await isHeld(selling.brand.id);
    await acceptAgreement(selling.owner.authHeader, selling.agreement.id);
    const clearedStorefront = await readStorefront(selling.product.id);
    const clearedBuyNow = await buyNow(selling);
    const clearedCart = await checkoutCart(selling);

    expect(heldStorefront).toEqual({ detailStatus: HTTP_STATUS.NOT_FOUND, isListed: false });
    expect(heldBuyNow.status).toBe(HTTP_STATUS.NOT_FOUND);
    expect(heldCart.body.code).toBe("ITEMS_UNAVAILABLE");
    expect(isHeldWithoutAgreement).toBe(true);
    expect(clearedStorefront).toEqual({ detailStatus: HTTP_STATUS.OK, isListed: true });
    expect(clearedBuyNow.status).toBe(HTTP_STATUS.CREATED);
    expect(clearedCart.status).toBe(HTTP_STATUS.CREATED);
  });

  it("refuses to sell a suspended brand that meets every requirement", async () => {
    const selling = await prepareSellingBrand();
    await setSellingEnforcement(selling.admin.authHeader, true);
    await clearBrand(selling);
    await prisma.brand.update({
      where: { id: selling.brand.id },
      data: { accountStatus: AccountStatus.SUSPENDED },
    });

    const singlePurchase = await buyNow(selling);
    const cartPurchase = await checkoutCart(selling);

    expect(singlePurchase.status).toBe(HTTP_STATUS.NOT_FOUND);
    expect(cartPurchase.body.code).toBe("ITEMS_UNAVAILABLE");
  });

  it("holds the brand again once a version that asks for re-acceptance takes effect", async () => {
    const selling = await prepareSellingBrand();
    await setSellingEnforcement(selling.admin.authHeader, true);
    await clearBrand(selling);
    await publishPolicyVersion(PolicyDocumentType.SELLER_AGREEMENT, {
      versionNumber: 2,
      requiresReacceptance: true,
      effectiveAt: addDays(new Date(), 7),
    });

    await sellingHoldService.recompute();
    const isHeldBeforeItTakesEffect = await isHeld(selling.brand.id);
    vi.useFakeTimers({ toFake: ["Date"], now: addDays(new Date(), 8) });
    await sellingHoldService.recompute();

    expect(isHeldBeforeItTakesEffect).toBe(false);
    expect(await isHeld(selling.brand.id)).toBe(true);
  });

  it("applies an immediately effective publication without waiting for the job", async () => {
    const selling = await prepareSellingBrand();
    await setSellingEnforcement(selling.admin.authHeader, true);
    await clearBrand(selling);

    const draft = await request(testApp)
      .post("/api/platform/policies/SELLER_AGREEMENT/versions")
      .set("Authorization", selling.admin.authHeader)
      .send({ title: "Seller agreement", body: "## Terms", requiresReacceptance: true });
    const published = await request(testApp)
      .post(`/api/platform/policies/versions/${draft.body.data.id}/publish`)
      .set("Authorization", selling.admin.authHeader)
      .send({});

    expect(published.status).toBe(HTTP_STATUS.OK);
    expect(await isHeld(selling.brand.id)).toBe(true);
  });
});

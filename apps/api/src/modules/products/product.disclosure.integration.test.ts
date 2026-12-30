import { randomUUID } from "node:crypto";

import request from "supertest";
import { describe, expect, it } from "vitest";

import { HTTP_STATUS } from "#constants/http.constants.js";
import { prisma } from "#db/prisma.js";
import { BrandRole, PolicyDocumentType } from "#generated/prisma/enums.js";
import { createAdminSession } from "#test/integration/auth-helpers.js";
import {
  approveCurrentSubmission,
  giveBrandBusinessDetails,
  saveVerification,
  setSellingEnforcement,
} from "#test/integration/brand-compliance-fixtures.js";
import { makeBrandPickupReady } from "#test/integration/hub-fixtures.js";
import { createPurchasableProduct } from "#test/integration/order-fixtures.js";
import {
  createSignedInBrandMember,
  publishPolicyVersion,
} from "#test/integration/policy-fixtures.js";
import {
  createBrandOwnerSession,
  createSizeStandard,
  ensureProductType,
} from "#test/integration/product-fixtures.js";
import { testApp } from "#test/integration/test-app.js";

const prepareProductBody = async (brandId: string) => {
  await ensureProductType();
  await makeBrandPickupReady(brandId);
  await giveBrandBusinessDetails(brandId);
  const { sizeStandardId, standardLabelId } = await createSizeStandard(brandId);
  const category = await prisma.category.create({
    data: { slug: `disclosure-${randomUUID().slice(0, 8)}`, name: "Disclosure Category" },
  });
  return {
    name: "Example Jacket",
    audience: "UNISEX",
    price: 3_200,
    type: "tops",
    categories: [category.slug],
    sizeStandardId,
    sizes: [{ standardLabelId, stock: 4 }],
  };
};

const uploadProduct = (authHeader: string, body: Record<string, unknown>) =>
  request(testApp).post("/api/products").set("Authorization", authHeader).send(body);

describe("product disclosure fields", () => {
  it("saves them, clears an emptied one and keeps the rest on update", async () => {
    const { authHeader, brandId } = await createBrandOwnerSession();
    const body = await prepareProductBody(brandId);

    const created = await uploadProduct(authHeader, {
      ...body,
      material: " Cotton ",
      careInstructions: "Cold wash",
    });
    const updated = await request(testApp)
      .patch(`/api/products/${created.body.data.id}`)
      .set("Authorization", authHeader)
      .send({ careInstructions: "" });

    expect(created.status).toBe(HTTP_STATUS.CREATED);
    expect(created.body.data).toMatchObject({ material: "Cotton", countryOfOrigin: null });
    expect(updated.body.data).toMatchObject({ material: "Cotton", careInstructions: null });
  });

  it("asks for material and country of origin once selling requirements are on", async () => {
    const admin = await createAdminSession();
    const agreement = await publishPolicyVersion(PolicyDocumentType.SELLER_AGREEMENT);
    const { authHeader, brandId } = await createBrandOwnerSession();
    const body = await prepareProductBody(brandId);
    await setSellingEnforcement(admin.authHeader, true);
    await request(testApp)
      .post("/api/policies/me/acceptances")
      .set("Authorization", authHeader)
      .send({
        versionIds: [agreement.id],
        signatoryName: "Example Person",
        signatoryRole: "Director",
      });

    const withoutDetails = await uploadProduct(authHeader, body);
    const withDetails = await uploadProduct(authHeader, {
      ...body,
      material: "Cotton",
      countryOfOrigin: "Nepal",
    });

    expect(withoutDetails.status).toBe(HTTP_STATUS.UNPROCESSABLE_ENTITY);
    expect(withoutDetails.body.code).toBe("PRODUCT_DETAILS_REQUIRED");
    expect(withDetails.status).toBe(HTTP_STATUS.CREATED);
  });
});

describe("GET /api/products/:id seller details", () => {
  it("shares the seller only once the business is verified, without personal details", async () => {
    const admin = await createAdminSession();
    const { brand, product } = await createPurchasableProduct(1_000);
    const owner = await createSignedInBrandMember(BrandRole.OWNER, brand.id);

    const before = await request(testApp).get(`/api/products/${product.id}`);
    await saveVerification(owner.authHeader);
    await approveCurrentSubmission(admin.authHeader, brand.id);
    const after = await request(testApp).get(`/api/products/${product.id}`);

    expect(before.body.data.seller).toBeNull();
    expect(Object.keys(after.body.data.seller).sort()).toEqual([
      "complaintContact",
      "legalName",
      "panNumber",
      "registeredAddress",
      "returnTerms",
      "vatNumber",
    ]);
    expect(after.body.data).toHaveProperty("material", null);
  });
});

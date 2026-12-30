import { randomUUID } from "node:crypto";

import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";

import { HTTP_STATUS } from "#constants/http.constants.js";
import { prisma } from "#db/prisma.js";
import { BrandVerificationStatus, PolicyDocumentType } from "#generated/prisma/enums.js";
import { createAdminSession } from "#test/integration/auth-helpers.js";
import {
  giveBrandBusinessDetails,
  setSellingEnforcement,
} from "#test/integration/brand-compliance-fixtures.js";
import { makeBrandPickupReady } from "#test/integration/hub-fixtures.js";
import { publishPolicyVersion } from "#test/integration/policy-fixtures.js";
import {
  type BrandOwnerSession,
  createBrandOwnerSession,
  createSizeStandard,
  ensureProductType,
} from "#test/integration/product-fixtures.js";
import { testApp } from "#test/integration/test-app.js";

let sellerAgreementId: string | undefined;

const acceptSellerAgreement = (authHeader: string, versionId: string) =>
  request(testApp)
    .post("/api/policies/me/acceptances")
    .set("Authorization", authHeader)
    .send({
      versionIds: [versionId],
      signatoryName: "Example Person",
      signatoryRole: "Director",
    });

const uploadProduct = async ({ authHeader, brandId }: BrandOwnerSession) => {
  if (sellerAgreementId) await acceptSellerAgreement(authHeader, sellerAgreementId);
  await ensureProductType();
  await makeBrandPickupReady(brandId);
  const { sizeStandardId, standardLabelId } = await createSizeStandard(brandId);
  const category = await prisma.category.create({
    data: { slug: `business-cat-${randomUUID().slice(0, 8)}`, name: "Business Category" },
  });
  return request(testApp)
    .post("/api/products")
    .set("Authorization", authHeader)
    .send({
      name: "Example Jacket",
      audience: "UNISEX",
      material: "Cotton",
      countryOfOrigin: "Nepal",
      price: 3_200,
      type: "tops",
      categories: [category.slug],
      sizeStandardId,
      sizes: [{ standardLabelId, stock: 4 }],
    });
};

const countProducts = (brandId: string) => prisma.product.count({ where: { brandId } });

describe("POST /api/products needs the brand's business details", () => {
  beforeEach(async () => {
    const admin = await createAdminSession();
    const agreement = await publishPolicyVersion(PolicyDocumentType.SELLER_AGREEMENT);
    sellerAgreementId = agreement.id;
    await setSellingEnforcement(admin.authHeader, true);
  });

  it("refuses a brand that has not added them", async () => {
    const session = await createBrandOwnerSession();

    const response = await uploadProduct(session);

    expect(response.status).toBe(HTTP_STATUS.FORBIDDEN);
    expect(response.body.code).toBe("BUSINESS_DETAILS_REQUIRED");
    expect(await countProducts(session.brandId)).toBe(0);
  });

  it("refuses a brand whose details were sent back", async () => {
    const session = await createBrandOwnerSession();
    await giveBrandBusinessDetails(session.brandId, BrandVerificationStatus.REJECTED);

    const response = await uploadProduct(session);

    expect(response.status).toBe(HTTP_STATUS.FORBIDDEN);
    expect(response.body.code).toBe("BUSINESS_DETAILS_REQUIRED");
    expect(await countProducts(session.brandId)).toBe(0);
  });

  it.each([BrandVerificationStatus.SUBMITTED, BrandVerificationStatus.VERIFIED])(
    "accepts a brand whose details are %s",
    async (status) => {
      const session = await createBrandOwnerSession();
      await giveBrandBusinessDetails(session.brandId, status);

      const response = await uploadProduct(session);

      expect(response.status).toBe(HTTP_STATUS.CREATED);
    },
  );

  it("leaves editing an existing product alone once the details are sent back", async () => {
    const session = await createBrandOwnerSession();
    await giveBrandBusinessDetails(session.brandId);
    const created = await uploadProduct(session);
    await giveBrandBusinessDetails(session.brandId, BrandVerificationStatus.REJECTED);

    const response = await request(testApp)
      .patch(`/api/products/${created.body.data.id}`)
      .set("Authorization", session.authHeader)
      .send({ name: "Renamed Jacket" });

    expect(response.status).toBe(HTTP_STATUS.OK);
  });
});

describe("POST /api/products while the selling requirements are switched off", () => {
  beforeEach(() => {
    sellerAgreementId = undefined;
  });

  it.each([undefined, BrandVerificationStatus.REJECTED])(
    "lets a brand with business details %s upload",
    async (status) => {
      const session = await createBrandOwnerSession();
      if (status) await giveBrandBusinessDetails(session.brandId, status);

      const response = await uploadProduct(session);

      expect(response.status).toBe(HTTP_STATUS.CREATED);
    },
  );
});

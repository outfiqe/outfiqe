import { randomUUID } from "node:crypto";

import request from "supertest";
import { describe, expect, it } from "vitest";

import { HTTP_STATUS } from "#constants/http.constants.js";
import { prisma } from "#db/prisma.js";
import { giveBrandBusinessDetails } from "#test/integration/brand-compliance-fixtures.js";
import {
  createDefaultPickupLocation,
  makeBrandPickupReady,
} from "#test/integration/hub-fixtures.js";
import { findSeededMunicipality } from "#test/integration/location-fixtures.js";
import {
  type BrandOwnerSession,
  createBrandOwnerSession,
  createSizeStandard,
  ensureProductType,
} from "#test/integration/product-fixtures.js";
import { testApp } from "#test/integration/test-app.js";

const MUNICIPALITY_NO_HUB_PICKS_UP_FROM = "Pokhara";
const DISTRICT_NO_HUB_PICKS_UP_FROM = "Kaski";

const uploadProduct = async ({ authHeader, brandId }: BrandOwnerSession) => {
  await ensureProductType();
  await giveBrandBusinessDetails(brandId);
  const { sizeStandardId, standardLabelId } = await createSizeStandard(brandId);
  const category = await prisma.category.create({
    data: { slug: `pickup-cat-${randomUUID().slice(0, 8)}`, name: "Pickup Test Category" },
  });
  return request(testApp)
    .post("/api/products")
    .set("Authorization", authHeader)
    .send({
      name: "Pickup Ready Jacket",
      audience: "UNISEX",
      price: 3_200,
      type: "tops",
      categories: [category.slug],
      sizeStandardId,
      sizes: [{ standardLabelId, stock: 4 }],
    });
};

describe("POST /api/products needs a pickup address Outfiqe collects from", () => {
  it("refuses a brand with no pickup address", async () => {
    const session = await createBrandOwnerSession();

    const response = await uploadProduct(session);

    expect(response.status).toBe(HTTP_STATUS.CONFLICT);
    expect(response.body.code).toBe("PICKUP_ADDRESS_REQUIRED");
    expect(await prisma.product.count({ where: { brandId: session.brandId } })).toBe(0);
  });

  it("refuses a brand whose main pickup address is outside every pickup area", async () => {
    const session = await createBrandOwnerSession();
    const uncoveredMunicipality = await findSeededMunicipality(
      MUNICIPALITY_NO_HUB_PICKS_UP_FROM,
      DISTRICT_NO_HUB_PICKS_UP_FROM,
    );
    await createDefaultPickupLocation(session.brandId, uncoveredMunicipality.id);

    const response = await uploadProduct(session);

    expect(response.status).toBe(HTTP_STATUS.CONFLICT);
    expect(response.body.code).toBe("PICKUP_ADDRESS_REQUIRED");
  });

  it("accepts a brand whose main pickup address a hub collects from", async () => {
    const session = await createBrandOwnerSession();
    await makeBrandPickupReady(session.brandId);

    const response = await uploadProduct(session);

    expect(response.status).toBe(HTTP_STATUS.CREATED);
  });
});

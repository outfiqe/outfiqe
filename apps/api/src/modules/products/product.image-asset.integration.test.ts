import { randomUUID } from "node:crypto";

import request from "supertest";
import { describe, expect, it } from "vitest";

import { prisma } from "#db/prisma.js";
import {
  BrandRole,
  ImageProcessingPriorityTier,
  ImageProcessingQualityTier,
  ImageProcessingStatus,
  UserRole,
} from "#generated/prisma/enums.js";
import { generateTokenpair } from "#lib/generate-token-pair.utils.js";
import { giveBrandBusinessDetails } from "#test/integration/brand-compliance-fixtures.js";
import { makeBrandPickupReady } from "#test/integration/hub-fixtures.js";
import {
  createSizeStandard,
  ensureProductType,
  type SizeStandardFixture,
} from "#test/integration/product-fixtures.js";
import { testApp } from "#test/integration/test-app.js";
import { uniquePhone } from "#test/integration/unique-values.js";

const createBrandOwner = async () => {
  const user = await prisma.user.create({
    data: {
      email: `${randomUUID()}@outfiqe.test`,
      name: "Owner",
      handle: `owner-${randomUUID().slice(0, 8)}`,
      phone: uniquePhone(),
      passwordHash: "not-used-in-tests",
      role: UserRole.BRAND_OWNER,
    },
  });
  const brand = await prisma.brand.create({
    data: {
      name: `Asset Brand ${randomUUID().slice(0, 6)}`,
      contactName: "Contact",
      email: `${randomUUID()}@brand.outfiqe.test`,
      phone: uniquePhone(),
      instagram: `@${randomUUID().slice(0, 8)}`,
    },
  });
  await prisma.brandMembership.create({
    data: { userId: user.id, brandId: brand.id, role: BrandRole.OWNER },
  });
  await makeBrandPickupReady(brand.id);
  await giveBrandBusinessDetails(brand.id);
  return { ...user, brandId: brand.id };
};

const authHeaderFor = (userId: string) => {
  const { accessToken } = generateTokenpair({ sub: userId, role: UserRole.BRAND_OWNER });
  return `Bearer ${accessToken}`;
};

const createCategory = async () => {
  const slug = `cat-${randomUUID().slice(0, 8)}`;
  await prisma.category.create({ data: { slug, name: "Test Category" } });
  return slug;
};

const createImageAsset = (ownerId: string) =>
  prisma.imageProcessingAsset.create({
    data: {
      ownerId,
      checksum: randomUUID().replace(/-/g, ""),
      priorityTier: ImageProcessingPriorityTier.STANDARD,
      qualityTier: ImageProcessingQualityTier.STANDARD,
      status: ImageProcessingStatus.PENDING,
      tempStorageKey: `temp/${randomUUID()}.jpg`,
    },
  });

const buildProductBody = (
  { sizeStandardId, standardLabelId }: SizeStandardFixture,
  categorySlug: string,
) => ({
  name: "Asset Linked Jacket",
  audience: "UNISEX",
  price: 3_200,
  type: "tops",
  categories: [categorySlug],
  sizeStandardId,
  sizes: [{ standardLabelId, stock: 4 }],
});

describe("POST /api/products image asset linking", () => {
  it("stores imageAssetId on the created product image at the matching position", async () => {
    const owner = await createBrandOwner();
    await ensureProductType();
    const sizeStandard = await createSizeStandard(owner.brandId);
    const categorySlug = await createCategory();
    const asset = await createImageAsset(owner.id);

    const response = await request(testApp)
      .post("/api/products")
      .set("Authorization", authHeaderFor(owner.id))
      .send({
        ...buildProductBody(sizeStandard, categorySlug),
        imageUrls: ["https://cdn.outfiqe.test/front.jpg", "https://cdn.outfiqe.test/back.jpg"],
        imageAssetIds: [asset.id, null],
      });

    expect(response.status).toBe(201);
    const images = await prisma.productImage.findMany({
      where: { productId: response.body.data.id },
      orderBy: { sortOrder: "asc" },
    });
    expect(images.map((image) => image.imageAssetId)).toEqual([asset.id, null]);
  });

  it("rejects an image asset that belongs to a different user", async () => {
    const owner = await createBrandOwner();
    const stranger = await createBrandOwner();
    await ensureProductType();
    const sizeStandard = await createSizeStandard(owner.brandId);
    const categorySlug = await createCategory();
    const strangersAsset = await createImageAsset(stranger.id);

    const response = await request(testApp)
      .post("/api/products")
      .set("Authorization", authHeaderFor(owner.id))
      .send({
        ...buildProductBody(sizeStandard, categorySlug),
        imageUrls: ["https://cdn.outfiqe.test/front.jpg"],
        imageAssetIds: [strangersAsset.id],
      });

    expect(response.status).toBe(404);
  });
});

describe("PATCH /api/products/:id image asset linking", () => {
  it("keeps a saved photo's asset when another photo is added and the order changes", async () => {
    const owner = await createBrandOwner();
    await ensureProductType();
    const sizeStandard = await createSizeStandard(owner.brandId);
    const categorySlug = await createCategory();
    const savedAsset = await createImageAsset(owner.id);
    const addedAsset = await createImageAsset(owner.id);
    const savedUrl = "https://cdn.outfiqe.test/saved.jpg";
    const addedUrl = "https://cdn.outfiqe.test/added.jpg";

    const { body: created } = await request(testApp)
      .post("/api/products")
      .set("Authorization", authHeaderFor(owner.id))
      .send({
        ...buildProductBody(sizeStandard, categorySlug),
        imageUrls: [savedUrl],
        imageAssetIds: [savedAsset.id],
      });

    const response = await request(testApp)
      .patch(`/api/products/${created.data.id}`)
      .set("Authorization", authHeaderFor(owner.id))
      .send({ imageUrls: [addedUrl, savedUrl], imageAssetIds: [addedAsset.id, null] });

    expect(response.status).toBe(200);
    const images = await prisma.productImage.findMany({
      where: { productId: created.data.id },
      orderBy: { sortOrder: "asc" },
    });
    expect(images.map(({ url, imageAssetId }) => ({ url, imageAssetId }))).toEqual([
      { url: addedUrl, imageAssetId: addedAsset.id },
      { url: savedUrl, imageAssetId: savedAsset.id },
    ]);
  });
});

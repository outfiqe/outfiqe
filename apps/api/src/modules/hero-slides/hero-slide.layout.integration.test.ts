import { randomUUID } from "node:crypto";

import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";

import { HTTP_STATUS } from "#constants/http.constants.js";
import { prisma } from "#db/prisma.js";
import { HeroSlideStatus, ProductStatus } from "#generated/prisma/enums.js";
import { redis } from "#redis/redis.client.js";
import { createAdminSession } from "#test/integration/auth-helpers.js";
import { createBrandOwnerSession, ensureProductType } from "#test/integration/product-fixtures.js";
import { testApp } from "#test/integration/test-app.js";

const HERO_SLIDES_PATH = "/api/hero-slides";
const PHONE_IMAGE_URL = "https://cdn.outfiqe.test/uploads/phone.jpg";

const SLIDE_TEXT = {
  tag: "Featured campaign",
  title: "Dress\nDifferent.",
  description: "New season. New you.",
  ctaLabel: "Shop the collection",
  ctaHref: "/shop",
};

type PublicSlide = { id: string; products: { id: string }[] };

beforeEach(async () => {
  await redis.flushdb();
});

const seedProduct = async (brandId: string, status: ProductStatus = ProductStatus.APPROVED) =>
  prisma.product.create({
    data: {
      brandId,
      name: `Hero fixture ${randomUUID().slice(0, 6)}`,
      price: 3_800,
      productTypeId: await ensureProductType(),
      status,
      sizes: { create: [{ label: "M", stock: 5, inStock: true, sortOrder: 0 }] },
    },
  });

const createSlide = async (body: Record<string, unknown>) => {
  const { authHeader } = await createAdminSession();
  return request(testApp)
    .post(HERO_SLIDES_PATH)
    .set("Authorization", authHeader)
    .send({ ...SLIDE_TEXT, status: HeroSlideStatus.PUBLISHED, ...body });
};

const updateSlide = async (id: string, body: Record<string, unknown>) => {
  const { authHeader } = await createAdminSession();
  return request(testApp)
    .patch(`${HERO_SLIDES_PATH}/${id}`)
    .set("Authorization", authHeader)
    .send(body);
};

const findPublicSlide = async (id: string) => {
  const response = await request(testApp).get(HERO_SLIDES_PATH);
  const slides: PublicSlide[] = response.body.data;
  return slides.find((slide) => slide.id === id);
};

describe("hero slide layout", () => {
  it("centres the photo and shows no extras when nothing is chosen", async () => {
    const created = await createSlide({});

    expect(created.status).toBe(HTTP_STATUS.CREATED);
    expect(await findPublicSlide(created.body.data.id)).toMatchObject({
      focusX: 50,
      focusY: 50,
      phoneImage: null,
      titleTone: "LIGHT",
      isSponsored: false,
      products: [],
    });
  });

  it("shows the chosen focus, phone photo, title colour and sponsored label", async () => {
    const created = await createSlide({
      focusX: 0,
      focusY: 100,
      phoneImageUrl: PHONE_IMAGE_URL,
      titleTone: "DARK_FIRST_LINE",
      isSponsored: true,
    });

    expect(await findPublicSlide(created.body.data.id)).toMatchObject({
      focusX: 0,
      focusY: 100,
      phoneImage: { url: PHONE_IMAGE_URL },
      titleTone: "DARK_FIRST_LINE",
      isSponsored: true,
    });
  });

  it("removes the phone photo when it is cleared", async () => {
    const created = await createSlide({ phoneImageUrl: PHONE_IMAGE_URL });

    await updateSlide(created.body.data.id, { phoneImageUrl: null, phoneImageAssetId: null });

    expect(await findPublicSlide(created.body.data.id)).toMatchObject({ phoneImage: null });
  });

  it.each([{ focusX: -1 }, { focusX: 101 }, { focusY: -1 }, { focusY: 101 }, { focusY: 12.5 }])(
    "rejects a focus outside the photo: %o",
    async (focus) => {
      const response = await createSlide(focus);

      expect(response.status).toBe(HTTP_STATUS.UNPROCESSABLE_ENTITY);
    },
  );
});

describe("hero slide products", () => {
  it("returns the products in the order they were chosen", async () => {
    const { brandId } = await createBrandOwnerSession();
    const first = await seedProduct(brandId);
    const second = await seedProduct(brandId);

    const created = await createSlide({ productIds: [second.id, first.id] });

    const slide = await findPublicSlide(created.body.data.id);
    expect(slide?.products.map(({ id }) => id)).toEqual([second.id, first.id]);
    expect(slide?.products[0]).toMatchObject({ name: second.name, price: 3_800 });
  });

  it("replaces the products on update and keeps them when they are not sent", async () => {
    const { brandId } = await createBrandOwnerSession();
    const first = await seedProduct(brandId);
    const second = await seedProduct(brandId);
    const created = await createSlide({ productIds: [first.id] });
    const slideId = created.body.data.id;

    await updateSlide(slideId, { productIds: [second.id] });
    const renamed = await updateSlide(slideId, { title: "New title" });

    expect(renamed.body.data.products).toEqual([
      expect.objectContaining({ id: second.id, name: second.name }),
    ]);
  });

  it("hides a product from shoppers once it is no longer on sale", async () => {
    const { brandId } = await createBrandOwnerSession();
    const product = await seedProduct(brandId);
    const created = await createSlide({ productIds: [product.id] });

    await prisma.product.update({
      where: { id: product.id },
      data: { status: ProductStatus.REJECTED },
    });
    await redis.flushdb();

    expect((await findPublicSlide(created.body.data.id))?.products).toEqual([]);
  });

  it("rejects a product that is not on sale", async () => {
    const { brandId } = await createBrandOwnerSession();
    const product = await seedProduct(brandId, ProductStatus.REJECTED);

    const response = await createSlide({ productIds: [product.id] });

    expect(response.status).toBe(HTTP_STATUS.UNPROCESSABLE_ENTITY);
  });

  it("rejects more than two products and the same product twice", async () => {
    const productId = randomUUID();

    const tooMany = await createSlide({ productIds: [randomUUID(), randomUUID(), randomUUID()] });
    const repeated = await createSlide({ productIds: [productId, productId] });

    expect(tooMany.status).toBe(HTTP_STATUS.UNPROCESSABLE_ENTITY);
    expect(repeated.status).toBe(HTTP_STATUS.UNPROCESSABLE_ENTITY);
  });
});

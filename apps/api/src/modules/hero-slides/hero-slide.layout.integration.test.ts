import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";

import { HTTP_STATUS } from "#constants/http.constants.js";
import { HeroSlideStatus } from "#generated/prisma/enums.js";
import { redis } from "#redis/redis.client.js";
import { createAdminSession } from "#test/integration/auth-helpers.js";
import { testApp } from "#test/integration/test-app.js";

const HERO_SLIDES_PATH = "/api/hero-slides";
const PHONE_IMAGE_URL = "https://cdn.outfiqe.test/uploads/phone.jpg";

const CACHE_REFRESH_TIMEOUT_MS = 3_000;

const SLIDE_TEXT = {
  tag: "Featured campaign",
  title: "Dress\nDifferent.",
  description: "New season. New you.",
  ctaLabel: "Shop the collection",
  ctaHref: "/shop",
};

type PublicSlide = { id: string };

beforeEach(async () => {
  await redis.flushdb();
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

const expectPublicSlide = async (id: string, expected: Record<string, unknown>) =>
  expect
    .poll(() => findPublicSlide(id), { timeout: CACHE_REFRESH_TIMEOUT_MS })
    .toMatchObject(expected);

describe("hero slide layout", () => {
  it("centres the photo and shows no extras when nothing is chosen", async () => {
    const created = await createSlide({});

    expect(created.status).toBe(HTTP_STATUS.CREATED);
    await expectPublicSlide(created.body.data.id, {
      focusX: 50,
      focusY: 50,
      phoneImage: null,
      titleTone: "LIGHT",
      isSponsored: false,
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

    await expectPublicSlide(created.body.data.id, {
      focusX: 0,
      focusY: 100,
      phoneImage: { url: PHONE_IMAGE_URL },
      titleTone: "DARK_FIRST_LINE",
      isSponsored: true,
    });
  });

  it("removes the phone photo when it is cleared", async () => {
    const created = await createSlide({ phoneImageUrl: PHONE_IMAGE_URL });

    const cleared = await updateSlide(created.body.data.id, {
      phoneImageUrl: null,
      phoneImageAssetId: null,
    });

    expect(cleared.status).toBe(HTTP_STATUS.OK);
    await expectPublicSlide(created.body.data.id, { phoneImage: null });
  });

  it.each([{ focusX: -1 }, { focusX: 101 }, { focusY: -1 }, { focusY: 101 }, { focusY: 12.5 }])(
    "rejects a focus outside the photo: %o",
    async (focus) => {
      const response = await createSlide(focus);

      expect(response.status).toBe(HTTP_STATUS.UNPROCESSABLE_ENTITY);
    },
  );
});

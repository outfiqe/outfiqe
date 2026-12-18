import { randomUUID } from "node:crypto";

import { computeChecksum } from "@outfiqe/image-pipeline";
import sharp from "sharp";
import request from "supertest";
import { afterEach, describe, expect, it, vi } from "vitest";

import { prisma } from "#db/prisma.js";
import { UserRole } from "#generated/prisma/enums.js";
import { generateTokenpair } from "#lib/generate-token-pair.utils.js";
import { storage } from "#storage/storage.js";
import { testApp } from "#test/integration/test-app.js";
import { uniquePhone } from "#test/integration/unique-values.js";

const PNG_SIGNATURE = Buffer.from("89504e470d0a1a0a", "hex");
const TINY_PNG_BASE64 =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=";

const createUser = async () =>
  prisma.user.create({
    data: {
      email: `upload-tester-${randomUUID()}@outfiqe.test`,
      name: "Upload Tester",
      handle: `upload-tester-${randomUUID().slice(0, 8)}`,
      phone: uniquePhone(),
      passwordHash: "not-used-in-tests",
      role: UserRole.CUSTOMER,
    },
  });

const authHeaderFor = (userId: string) => {
  const { accessToken } = generateTokenpair({ sub: userId, role: UserRole.CUSTOMER });
  return `Bearer ${accessToken}`;
};

afterEach(() => {
  vi.restoreAllMocks();
});

describe("POST /api/uploads", () => {
  it("rejects an unauthenticated upload", async () => {
    const response = await request(testApp)
      .post("/api/uploads")
      .attach("files", Buffer.from(TINY_PNG_BASE64, "base64"), {
        filename: "photo.png",
        contentType: "image/png",
      });

    expect(response.status).toBe(401);
  });

  it("rejects an image over the size limit with a message that states the limit", async () => {
    const user = await createUser();
    const oversized = Buffer.alloc(5 * 1024 * 1024 + 1, 1);

    const response = await request(testApp)
      .post("/api/uploads")
      .set("Authorization", authHeaderFor(user.id))
      .attach("files", oversized, { filename: "big.png", contentType: "image/png" });

    expect(response.status).toBe(422);
    expect(response.body.code).toBe("INVALID_FILE");
    expect(response.body.message).toBe("Each image must be 5 MB or smaller.");
  });

  it("rejects a disallowed file type with a clear message", async () => {
    const user = await createUser();

    const response = await request(testApp)
      .post("/api/uploads")
      .set("Authorization", authHeaderFor(user.id))
      .attach("files", Buffer.from("%PDF-1.4"), {
        filename: "doc.pdf",
        contentType: "application/pdf",
      });

    expect(response.status).toBe(422);
    expect(response.body.message).toBe("Only JPEG, PNG or WebP images are allowed.");
  });

  it("rejects HTML content disguised with an image content type", async () => {
    const user = await createUser();

    const response = await request(testApp)
      .post("/api/uploads")
      .set("Authorization", authHeaderFor(user.id))
      .attach("files", Buffer.from("<!doctype html><script>alert(1)</script>"), {
        filename: "evil.html",
        contentType: "image/png",
      });

    expect(response.status).toBe(422);
    expect(response.body.code).toBe("INVALID_FILE");
  });

  it("rejects an SVG disguised with an image content type", async () => {
    const user = await createUser();

    const response = await request(testApp)
      .post("/api/uploads")
      .set("Authorization", authHeaderFor(user.id))
      .attach("files", Buffer.from("<svg xmlns='http://www.w3.org/2000/svg'></svg>"), {
        filename: "evil.svg",
        contentType: "image/png",
      });

    expect(response.status).toBe(422);
    expect(response.body.code).toBe("INVALID_FILE");
  });

  it("stores a real image with an image extension even when the filename claims .html", async () => {
    const user = await createUser();

    const response = await request(testApp)
      .post("/api/uploads")
      .set("Authorization", authHeaderFor(user.id))
      .attach("files", Buffer.from(TINY_PNG_BASE64, "base64"), {
        filename: "pretends-to-be.html",
        contentType: "image/png",
      });

    expect(response.status).toBe(200);
    const [uploaded] = response.body.data.files;
    expect(uploaded.key).toMatch(/\.png$/);
    expect(uploaded.key).not.toMatch(/html/);
    expect(uploaded.url).toMatch(/\.png$/);
  });
});

describe("POST /api/uploads/pipeline", () => {
  it("stores each file, queues it for processing, and returns its image asset id", async () => {
    const user = await createUser();

    const response = await request(testApp)
      .post("/api/uploads/pipeline")
      .set("Authorization", authHeaderFor(user.id))
      .attach("files", Buffer.from(TINY_PNG_BASE64, "base64"), {
        filename: "photo.png",
        contentType: "image/png",
      });

    expect(response.status).toBe(200);
    const [uploaded] = response.body.data.files;
    expect(uploaded.url).toMatch(/^https?:\/\//);
    expect(uploaded.assetId).toMatch(/^[0-9a-f-]{36}$/);

    const asset = await prisma.imageProcessingAsset.findUnique({ where: { id: uploaded.assetId } });
    expect(asset?.ownerId).toBe(user.id);
    expect(asset?.status).toBe("PENDING");
  });

  const buildPng = (width: number, height: number) =>
    sharp({
      create: { width, height, channels: 3, background: { r: 120, g: 80, b: 60 } },
    })
      .png()
      .toBuffer();

  const uploadThroughPipeline = (userId: string, photo: Buffer) =>
    request(testApp)
      .post("/api/uploads/pipeline")
      .set("Authorization", authHeaderFor(userId))
      .attach("files", photo, { filename: "photo.png", contentType: "image/png" });

  it("records the photo's pixel size and the url it handed back on the asset", async () => {
    const user = await createUser();

    const response = await uploadThroughPipeline(user.id, await buildPng(191, 100));

    expect(response.status).toBe(200);
    const [uploaded] = response.body.data.files;
    const asset = await prisma.imageProcessingAsset.findUniqueOrThrow({
      where: { id: uploaded.assetId },
    });
    expect(asset.width).toBe(191);
    expect(asset.height).toBe(100);
    expect(asset.sourceUrl).toBe(uploaded.url);
  });

  it("hands back the first url again when the same photo is uploaded twice", async () => {
    const user = await createUser();
    const photo = await buildPng(80, 100);

    const first = await uploadThroughPipeline(user.id, photo);
    const second = await uploadThroughPipeline(user.id, photo);

    const [firstUpload] = first.body.data.files;
    const [secondUpload] = second.body.data.files;
    expect(secondUpload.assetId).toBe(firstUpload.assetId);
    expect(secondUpload.url).toBe(firstUpload.url);
  });

  it("fills in the size and url of an earlier asset that was stored without them", async () => {
    const user = await createUser();
    const photo = await buildPng(90, 160);
    const legacyAsset = await prisma.imageProcessingAsset.create({
      data: {
        ownerId: user.id,
        checksum: computeChecksum(photo),
        priorityTier: "STANDARD",
        qualityTier: "STANDARD",
        tempStorageKey: `temp/${randomUUID()}.png`,
      },
    });

    const response = await uploadThroughPipeline(user.id, photo);

    const [uploaded] = response.body.data.files;
    expect(uploaded.assetId).toBe(legacyAsset.id);
    const filledAsset = await prisma.imageProcessingAsset.findUniqueOrThrow({
      where: { id: legacyAsset.id },
    });
    expect(filledAsset.width).toBe(90);
    expect(filledAsset.height).toBe(160);
    expect(filledAsset.sourceUrl).toBe(uploaded.url);
  });

  it("rejects a pipeline upload that cannot be decoded as an image", async () => {
    const user = await createUser();
    const brokenPng = Buffer.concat([PNG_SIGNATURE, Buffer.from("not really a png")]);

    const storageUpload = vi.spyOn(storage, "upload");

    const response = await uploadThroughPipeline(user.id, brokenPng);

    expect(response.status).toBe(422);
    expect(storageUpload).not.toHaveBeenCalled();
    expect(await prisma.imageProcessingAsset.count({ where: { ownerId: user.id } })).toBe(0);
  });

  it("rejects an unauthenticated pipeline upload", async () => {
    const response = await request(testApp)
      .post("/api/uploads/pipeline")
      .attach("files", Buffer.from(TINY_PNG_BASE64, "base64"), {
        filename: "photo.png",
        contentType: "image/png",
      });

    expect(response.status).toBe(401);
  });
});

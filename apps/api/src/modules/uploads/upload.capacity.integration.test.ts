import { randomUUID } from "node:crypto";
import { mkdir, readdir } from "node:fs/promises";

import request from "supertest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { env } from "#config/env.config.js";
import { UPLOAD_REQUEST_LIMIT, UPLOAD_VOLUME_LIMIT } from "#constants/request-limits.constants.js";
import { prisma } from "#db/prisma.js";
import { UserRole } from "#generated/prisma/enums.js";
import { generateTokenpair } from "#lib/generate-token-pair.utils.js";
import { resolvedTempUploadDir } from "#modules/image-processing/image-processing.storage.js";
import { redis } from "#redis/redis.client.js";
import { redisKeys } from "#redis/redis.keys.js";
import { resolvedUploadsDir } from "#storage/storage.factory.js";
import { storage } from "#storage/storage.js";
import { testApp } from "#test/integration/test-app.js";
import { uniquePhone } from "#test/integration/unique-values.js";

const TINY_PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
  "base64",
);

const MULTIPLE_FILE_ROUTE = { path: "/api/uploads", field: "files" };
const PIPELINE_ROUTE = { path: "/api/uploads/pipeline", field: "files" };
const IMAGE_PROCESSING_ROUTE = { path: "/api/image-processing", field: "file" };
const UPLOAD_ROUTES = [MULTIPLE_FILE_ROUTE, PIPELINE_ROUTE, IMAGE_PROCESSING_ROUTE];

type UploadRoute = (typeof UPLOAD_ROUTES)[number];

const configuredDiskFloor = env.UPLOADS_MIN_FREE_DISK_MEGABYTES;

const createUserId = async () => {
  const { id } = await prisma.user.create({
    data: {
      email: `upload-limits-${randomUUID()}@outfiqe.test`,
      name: "Upload Limits Tester",
      handle: `upload-limits-${randomUUID().slice(0, 8)}`,
      phone: uniquePhone(),
      passwordHash: "not-used-in-tests",
      role: UserRole.CUSTOMER,
    },
  });
  return id;
};

const uploadPhoto = (userId: string, { path, field }: UploadRoute, filename = "photo.png") => {
  const { accessToken } = generateTokenpair({ sub: userId, role: UserRole.CUSTOMER });
  return request(testApp)
    .post(path)
    .set("Authorization", `Bearer ${accessToken}`)
    .attach(field, TINY_PNG, { filename, contentType: "image/png" });
};

const recordUsage = (namespace: string, identifier: string, used: number) =>
  redis.set(redisKeys.rateLimit(namespace, identifier), used, "PX", 60_000);

const readUsage = async (namespace: string, identifier: string) =>
  Number(await redis.get(redisKeys.rateLimit(namespace, identifier)));

const countStoredAssets = (userId: string) =>
  prisma.imageProcessingAsset.count({ where: { ownerId: userId } });

beforeEach(async () => {
  await mkdir(resolvedUploadsDir, { recursive: true });
});

afterEach(() => {
  env.UPLOADS_MIN_FREE_DISK_MEGABYTES = configuredDiskFloor;
  vi.restoreAllMocks();
});

describe("upload capacity limits", () => {
  it.each(UPLOAD_ROUTES)(
    "refuses $path while free disk space is below the floor",
    async (route) => {
      const userId = await createUserId();
      const storageUpload = vi.spyOn(storage, "upload");
      env.UPLOADS_MIN_FREE_DISK_MEGABYTES = Number.MAX_SAFE_INTEGER;

      const response = await uploadPhoto(userId, route);

      expect(response.status).toBe(503);
      expect(response.body.code).toBe("UPLOADS_UNAVAILABLE");
      expect(storageUpload).not.toHaveBeenCalled();
      expect(await countStoredAssets(userId)).toBe(0);
    },
  );

  it.each(UPLOAD_ROUTES)("shares one hourly request allowance with $path", async (route) => {
    const userId = await createUserId();
    const storageUpload = vi.spyOn(storage, "upload");
    await recordUsage(UPLOAD_REQUEST_LIMIT.NAMESPACE, userId, UPLOAD_REQUEST_LIMIT.MAX_REQUESTS);

    const response = await uploadPhoto(userId, route);

    expect(response.status).toBe(429);
    expect(response.body.code).toBe("UPLOAD_LIMIT_REACHED");
    expect(Number(response.headers["retry-after"])).toBeGreaterThan(0);
    expect(storageUpload).not.toHaveBeenCalled();
    expect(await countStoredAssets(userId)).toBe(0);
  });

  it.each(UPLOAD_ROUTES)("shares one hourly volume allowance with $path", async (route) => {
    const userId = await createUserId();
    const storageUpload = vi.spyOn(storage, "upload");
    const { namespace, maxBytes, message } = UPLOAD_VOLUME_LIMIT.STANDARD.USER_HOURLY;
    await recordUsage(namespace, userId, maxBytes);

    const response = await uploadPhoto(userId, route);

    expect(response.status).toBe(429);
    expect(response.body.code).toBe("UPLOAD_LIMIT_REACHED");
    expect(response.body.message).toContain(message);
    expect(response.body.message).toContain("Please try again in");
    expect(Number(response.headers["retry-after"])).toBeGreaterThan(0);
    expect(storageUpload).not.toHaveBeenCalled();
    expect(await countStoredAssets(userId)).toBe(0);
  });

  it("adds the received bytes of every upload route to the same counters", async () => {
    const userId = await createUserId();

    for (const route of UPLOAD_ROUTES) {
      const response = await uploadPhoto(userId, route);
      expect(response.status).toBeLessThan(300);
    }

    const expectedBytes = TINY_PNG.length * UPLOAD_ROUTES.length;
    const { USER_HOURLY, USER_DAILY } = UPLOAD_VOLUME_LIMIT.STANDARD;
    expect(await readUsage(USER_HOURLY.namespace, userId)).toBe(expectedBytes);
    expect(await readUsage(USER_DAILY.namespace, userId)).toBe(expectedBytes);
    expect(await redis.pttl(redisKeys.rateLimit(USER_DAILY.namespace, userId))).toBeGreaterThan(0);
  });

  it("does not use up the hourly allowance when the daily one refuses the upload", async () => {
    const userId = await createUserId();
    const { namespace, maxBytes } = UPLOAD_VOLUME_LIMIT.STANDARD.USER_DAILY;
    await recordUsage(namespace, userId, maxBytes);

    const response = await uploadPhoto(userId, MULTIPLE_FILE_ROUTE);

    expect(response.status).toBe(429);
    expect(await readUsage(UPLOAD_VOLUME_LIMIT.STANDARD.USER_HOURLY.namespace, userId)).toBe(0);
  });

  it("deletes the temp file of a refused disk-stored upload", async () => {
    const userId = await createUserId();
    const markerExtension = `.refused-${randomUUID().slice(0, 8)}`;
    const { namespace, maxBytes } = UPLOAD_VOLUME_LIMIT.STANDARD.USER_HOURLY;
    await recordUsage(namespace, userId, maxBytes);

    const response = await uploadPhoto(userId, IMAGE_PROCESSING_ROUTE, `photo${markerExtension}`);

    expect(response.status).toBe(429);
    const tempFiles = await readdir(resolvedTempUploadDir);
    expect(tempFiles.filter((fileName) => fileName.endsWith(markerExtension))).toEqual([]);
  });
});

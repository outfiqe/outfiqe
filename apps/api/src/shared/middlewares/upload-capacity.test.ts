import { once } from "node:events";
import { createServer, request as httpRequest } from "node:http";

import express, { type Response } from "express";
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  env: { UPLOADS_MIN_FREE_DISK_MEGABYTES: 4096 },
  readFreeDiskMegabytes: vi.fn(),
  consumeAllowances: vi.fn(),
  incrWithExpiry: vi.fn(),
}));

vi.mock("#config/env.config.js", () => ({ env: mocks.env }));
vi.mock("#lib/disk-space.utils.js", () => ({
  readFreeDiskMegabytes: mocks.readFreeDiskMegabytes,
}));
vi.mock("#lib/winston.utils.js", () => ({ default: { error: vi.fn(), warn: vi.fn() } }));
vi.mock("#generated/prisma/client.js", () => ({
  Prisma: { PrismaClientKnownRequestError: class extends Error {} },
}));
vi.mock("#lib/handle.utils.js", () => ({ HandleCollisionError: class extends Error {} }));
vi.mock("#storage/storage.factory.js", () => ({ resolvedUploadsDir: "uploads" }));
vi.mock("#redis/redis.client.js", () => ({
  redis: {
    consumeAllowances: mocks.consumeAllowances,
    incrWithExpiry: mocks.incrWithExpiry,
    pttl: vi.fn(),
  },
}));
vi.mock("./require-auth.js", () => ({
  getAuthPrincipal: (res: Response) => res.locals.auth,
  requireAuthPrincipal: (res: Response) => res.locals.auth,
}));

const { errorHandler } = await import("./error-handler.js");
const { enforceUploadVolume, holdUploadSlot, refuseUploadsWhenDiskIsLow } =
  await import("./upload-capacity.js");
const { UPLOAD_CONCURRENCY_LIMIT, UPLOAD_VOLUME_LIMIT } =
  await import("#constants/request-limits.constants.js");

const USER_HEADER = "x-test-user";
const ROLE_HEADER = "x-test-role";

const fileOfSize = (size: number): Express.Multer.File => ({
  fieldname: "files",
  originalname: "photo.png",
  encoding: "7bit",
  mimetype: "image/png",
  size,
  destination: "",
  filename: "",
  path: "",
  buffer: Buffer.alloc(0),
  stream: process.stdin,
});

const buildApp = () => {
  const heldResponses: Response[] = [];
  const app = express();
  app.use((req, res, next) => {
    res.locals.auth = {
      userId: req.get(USER_HEADER) ?? "user-1",
      role: req.get(ROLE_HEADER) ?? "CUSTOMER",
    };
    next();
  });
  app.post("/disk", refuseUploadsWhenDiskIsLow, (_req, res) => {
    res.sendStatus(200);
  });
  app.post("/slow", holdUploadSlot, (_req, res) => {
    heldResponses.push(res);
  });
  app.post(
    "/volume",
    (req, _res, next) => {
      const fileSize = Number(req.query.bytes ?? 0);
      if (fileSize > 0) req.files = [fileOfSize(fileSize)];
      next();
    },
    enforceUploadVolume,
    (_req, res) => {
      res.sendStatus(200);
    },
  );
  app.use(errorHandler);
  return { app, heldResponses };
};

const listenOnFreePort = async () => {
  const { app, heldResponses } = buildApp();
  const server = createServer(app);
  server.listen(0);
  await once(server, "listening");
  const serverAddress = server.address();
  if (!serverAddress || typeof serverAddress === "string") throw new Error("No port to call");
  const { port } = serverAddress;

  const startUpload = (userId: string) => {
    const upload = httpRequest({
      port,
      method: "POST",
      path: "/slow",
      headers: { [USER_HEADER]: userId },
    });
    const outcome = new Promise<number | undefined>((resolve) => {
      upload.on("response", (response) => {
        response.resume();
        resolve(response.statusCode);
      });
      upload.on("error", () => resolve(undefined));
    });
    upload.end();
    return { upload, outcome };
  };

  const waitForHeld = (count: number) =>
    vi.waitFor(() => expect(heldResponses).toHaveLength(count));

  const closeServer = async () => {
    server.closeAllConnections();
    server.close();
    await vi.waitFor(() => expect(heldResponses.every((held) => held.closed)).toBe(true));
  };

  return { heldResponses, startUpload, waitForHeld, closeServer };
};

beforeEach(() => {
  vi.resetAllMocks();
  mocks.readFreeDiskMegabytes.mockResolvedValue(10_000);
  mocks.consumeAllowances.mockResolvedValue([0, 0]);
  mocks.incrWithExpiry.mockResolvedValue(1);
});

describe("refuseUploadsWhenDiskIsLow", () => {
  it("refuses with a safe message below the floor", async () => {
    mocks.readFreeDiskMegabytes.mockResolvedValue(4095);

    const response = await request(buildApp().app).post("/disk");

    expect(response.status).toBe(503);
    expect(response.body.code).toBe("UPLOADS_UNAVAILABLE");
    expect(response.body.message).not.toMatch(/disk|4096|4095/i);
    expect(response.headers["retry-after"]).toBeDefined();
  });

  it("allows uploads at the floor", async () => {
    mocks.readFreeDiskMegabytes.mockResolvedValue(4096);

    const response = await request(buildApp().app).post("/disk");

    expect(response.status).toBe(200);
  });

  it("does not block uploads when free space cannot be read", async () => {
    mocks.readFreeDiskMegabytes.mockRejectedValue(new Error("statfs unavailable"));

    const response = await request(buildApp().app).post("/disk");

    expect(response.status).toBe(200);
  });
});

describe("holdUploadSlot", () => {
  it("caps uploads in progress per user and frees the slot on finish and on abort", async () => {
    const { heldResponses, startUpload, waitForHeld, closeServer } = await listenOnFreePort();
    const { MAX_PER_USER } = UPLOAD_CONCURRENCY_LIMIT;

    const uploads = Array.from({ length: MAX_PER_USER }, () => startUpload("busy-user"));
    await waitForHeld(MAX_PER_USER);
    await expect(startUpload("busy-user").outcome).resolves.toBe(429);

    heldResponses[0]?.sendStatus(200);
    await vi.waitFor(() => expect(heldResponses[0]?.closed).toBe(true));
    startUpload("busy-user");
    await waitForHeld(MAX_PER_USER + 1);

    for (const { upload } of uploads) upload.destroy();
    await vi.waitFor(() => expect(heldResponses[1]?.closed).toBe(true));
    startUpload("busy-user");
    await waitForHeld(MAX_PER_USER + 2);

    await closeServer();
  });

  it("caps uploads in progress for the whole process", async () => {
    const { startUpload, waitForHeld, closeServer } = await listenOnFreePort();
    const { MAX_PER_PROCESS } = UPLOAD_CONCURRENCY_LIMIT;

    for (let index = 0; index < MAX_PER_PROCESS; index += 1) startUpload(`user-${index}`);
    await waitForHeld(MAX_PER_PROCESS);

    await expect(startUpload("one-more-user").outcome).resolves.toBe(503);

    await closeServer();
  });
});

describe("enforceUploadVolume", () => {
  it("counts the received bytes against the user and network allowances", async () => {
    await request(buildApp().app).post("/volume?bytes=1234");

    const [keyCount, hourKey, dayKey, networkKey, receivedBytes] =
      mocks.consumeAllowances.mock.calls[0] ?? [];
    expect(keyCount).toBe(3);
    expect(hourKey).toBe(`ratelimit:${UPLOAD_VOLUME_LIMIT.STANDARD.USER_HOURLY.namespace}:user-1`);
    expect(dayKey).toBe(`ratelimit:${UPLOAD_VOLUME_LIMIT.STANDARD.USER_DAILY.namespace}:user-1`);
    expect(networkKey).toContain(UPLOAD_VOLUME_LIMIT.STANDARD.NETWORK_DAILY.namespace);
    expect(receivedBytes).toBe(1234);
  });

  it("refuses with the exceeded allowance's message and Retry-After", async () => {
    mocks.consumeAllowances.mockResolvedValue([2, 90_000]);

    const response = await request(buildApp().app).post("/volume?bytes=1");

    expect(response.status).toBe(429);
    expect(response.body.code).toBe("UPLOAD_LIMIT_REACHED");
    expect(response.body.message).toBe(
      `${UPLOAD_VOLUME_LIMIT.STANDARD.USER_DAILY.message} Please try again in 2 minutes.`,
    );
    expect(response.headers["retry-after"]).toBe("90");
  });

  it.each(["BRAND_OWNER", "ADMIN", "TENANT_STAFF"])(
    "uses the larger allowances for a %s account",
    async (role) => {
      await request(buildApp().app).post("/volume?bytes=1").set(ROLE_HEADER, role);

      const [, hourKey, dayKey, networkKey, , hourLimit] =
        mocks.consumeAllowances.mock.calls[0] ?? [];
      const { USER_HOURLY, USER_DAILY, NETWORK_DAILY } = UPLOAD_VOLUME_LIMIT.VERIFIED;
      expect(hourKey).toContain(USER_HOURLY.namespace);
      expect(dayKey).toContain(USER_DAILY.namespace);
      expect(networkKey).toContain(NETWORK_DAILY.namespace);
      expect(hourLimit).toBe(USER_HOURLY.maxBytes);
    },
  );

  it("lets the upload through when Redis is unavailable", async () => {
    mocks.consumeAllowances.mockRejectedValue(new Error("redis down"));

    const response = await request(buildApp().app).post("/volume?bytes=1");

    expect(response.status).toBe(200);
  });

  it("does nothing for a request without files", async () => {
    const response = await request(buildApp().app).post("/volume");

    expect(response.status).toBe(200);
    expect(mocks.consumeAllowances).not.toHaveBeenCalled();
  });
});

import express from "express";
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  incrWithExpiry: vi.fn(),
  pttl: vi.fn(),
}));

vi.mock("#lib/winston.utils.js", () => ({ default: { error: vi.fn(), warn: vi.fn() } }));
vi.mock("#generated/prisma/client.js", () => ({
  Prisma: { PrismaClientKnownRequestError: class extends Error {} },
}));
vi.mock("#lib/handle.utils.js", () => ({ HandleCollisionError: class extends Error {} }));
vi.mock("#redis/redis.client.js", () => ({
  redis: { incrWithExpiry: mocks.incrWithExpiry, pttl: mocks.pttl },
}));

const { errorHandler } = await import("./error-handler.js");
const { rateLimit } = await import("./rate-limit.js");
const { limitAuthenticatedWrite } = await import("./authenticated-write-limit.js");
const { AUTHENTICATED_WRITE_LIMIT } = await import("#constants/request-limits.constants.js");

const buildLimitedApp = (errorCode?: string) => {
  const app = express();
  app.use(
    rateLimit({
      namespace: "example",
      windowMs: 60_000,
      max: 1,
      keyGenerator: () => "caller",
      ...(errorCode ? { errorCode } : {}),
    }),
  );
  app.get("/", (_req, res) => {
    res.sendStatus(200);
  });
  app.use(errorHandler);
  return app;
};

const buildSignedInApp = () => {
  const app = express();
  app.use((_req, res, next) => {
    res.locals.auth = { userId: "user-1" };
    next();
  });
  app.use(limitAuthenticatedWrite, limitAuthenticatedWrite);
  app.use((_req, res) => {
    res.sendStatus(200);
  });
  app.use(errorHandler);
  return app;
};

beforeEach(() => {
  vi.resetAllMocks();
  mocks.incrWithExpiry.mockResolvedValue(1);
  mocks.pttl.mockResolvedValue(30_000);
});

describe("rateLimit", () => {
  it("answers 429 with Retry-After and the default code past the limit", async () => {
    mocks.incrWithExpiry.mockResolvedValue(2);

    const response = await request(buildLimitedApp()).get("/");

    expect(response.status).toBe(429);
    expect(response.body.code).toBe("RATE_LIMITED");
    expect(response.headers["retry-after"]).toBe("30");
  });

  it("uses the given error code", async () => {
    mocks.incrWithExpiry.mockResolvedValue(2);

    const response = await request(buildLimitedApp("EXAMPLE_LIMIT_REACHED")).get("/");

    expect(response.body.code).toBe("EXAMPLE_LIMIT_REACHED");
  });

  it("lets the request through when Redis is unavailable", async () => {
    mocks.incrWithExpiry.mockRejectedValue(new Error("redis down"));

    const response = await request(buildLimitedApp()).get("/");

    expect(response.status).toBe(200);
  });
});

describe("limitAuthenticatedWrite", () => {
  it("counts a write once even when it passes the check twice", async () => {
    await request(buildSignedInApp()).post("/");

    expect(mocks.incrWithExpiry).toHaveBeenCalledExactlyOnceWith(
      `ratelimit:${AUTHENTICATED_WRITE_LIMIT.NAMESPACE}:user-1`,
      AUTHENTICATED_WRITE_LIMIT.WINDOW_MS,
    );
  });

  it("does not count reads", async () => {
    await request(buildSignedInApp()).get("/");
    await request(buildSignedInApp()).head("/");
    await request(buildSignedInApp()).options("/");

    expect(mocks.incrWithExpiry).not.toHaveBeenCalled();
  });

  it("refuses a write past the limit", async () => {
    mocks.incrWithExpiry.mockResolvedValue(AUTHENTICATED_WRITE_LIMIT.MAX_REQUESTS + 1);

    const response = await request(buildSignedInApp()).delete("/");

    expect(response.status).toBe(429);
    expect(response.headers["retry-after"]).toBe("30");
  });
});

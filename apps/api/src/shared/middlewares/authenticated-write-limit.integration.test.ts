import { randomUUID } from "node:crypto";

import request from "supertest";
import { describe, expect, it } from "vitest";

import { AUTHENTICATED_WRITE_LIMIT } from "#constants/request-limits.constants.js";
import { UserRole } from "#generated/prisma/enums.js";
import { generateTokenpair } from "#lib/generate-token-pair.utils.js";
import { redis } from "#redis/redis.client.js";
import { redisKeys } from "#redis/redis.keys.js";
import { testApp } from "#test/integration/test-app.js";

const signIn = () => {
  const userId = randomUUID();
  const { accessToken } = generateTokenpair({ sub: userId, role: UserRole.CUSTOMER });
  const writeCountKey = redisKeys.rateLimit(AUTHENTICATED_WRITE_LIMIT.NAMESPACE, userId);
  return { authorization: `Bearer ${accessToken}`, writeCountKey };
};

const openTicket = (authorization: string) =>
  request(testApp).post("/api/support/tickets").set("Authorization", authorization).send({});

const listOwnTickets = (authorization: string) =>
  request(testApp).get("/api/support/tickets/mine").set("Authorization", authorization);

describe("signed-in write limit", () => {
  it("counts writes once each, across routes, and leaves reads alone", async () => {
    const { authorization, writeCountKey } = signIn();

    await openTicket(authorization);
    await request(testApp).post("/api/uploads").set("Authorization", authorization);
    await listOwnTickets(authorization);

    expect(Number(await redis.get(writeCountKey))).toBe(2);
  });

  it("refuses writes past the limit with Retry-After while reads still work", async () => {
    const { authorization, writeCountKey } = signIn();
    await redis.set(writeCountKey, AUTHENTICATED_WRITE_LIMIT.MAX_REQUESTS, "PX", 60_000);

    const write = await openTicket(authorization);
    const read = await listOwnTickets(authorization);

    expect(write.status).toBe(429);
    expect(write.body.code).toBe("RATE_LIMITED");
    expect(Number(write.headers["retry-after"])).toBeGreaterThan(0);
    expect(read.status).toBe(200);
  });
});

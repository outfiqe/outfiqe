import express from "express";
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { resolveClientIp, resolveHandshakeClientIp, TRUSTED_PROXY_HOPS } from "./client-ip.js";

const ORIGIN_SECRET = "edge-secret-used-only-by-this-test";
const VISITOR_IP = "103.129.10.20";

const mockedEnv = vi.hoisted(() => ({ ORIGIN_SECRET: undefined as string | undefined }));

vi.mock("#config/env.config.js", () => ({ env: mockedEnv }));

const readResolvedIp = (headers: Record<string, string>) => {
  const app = express();
  app.use(resolveClientIp);
  app.get("/", (req, res) => {
    res.json({ ip: req.ip });
  });
  return request(app).get("/").set(headers);
};

describe("resolveClientIp", () => {
  beforeEach(() => {
    mockedEnv.ORIGIN_SECRET = ORIGIN_SECRET;
  });

  it("uses the visitor address when the request carries our edge secret", async () => {
    const response = await readResolvedIp({
      "x-origin-secret": ORIGIN_SECRET,
      "x-vercel-forwarded-for": VISITOR_IP,
    });

    expect(response.body.ip).toBe(VISITOR_IP);
  });

  it("takes the first address when several are listed", async () => {
    const response = await readResolvedIp({
      "x-origin-secret": ORIGIN_SECRET,
      "x-vercel-forwarded-for": `${VISITOR_IP}, 76.76.21.21`,
    });

    expect(response.body.ip).toBe(VISITOR_IP);
  });

  it("ignores a visitor address sent with the wrong secret", async () => {
    const response = await readResolvedIp({
      "x-origin-secret": "guessed-secret",
      "x-vercel-forwarded-for": VISITOR_IP,
    });

    expect(response.body.ip).not.toBe(VISITOR_IP);
  });

  it("ignores a visitor address sent with no secret", async () => {
    const response = await readResolvedIp({ "x-vercel-forwarded-for": VISITOR_IP });

    expect(response.body.ip).not.toBe(VISITOR_IP);
  });

  it("ignores the headers until a secret is configured", async () => {
    mockedEnv.ORIGIN_SECRET = undefined;

    const response = await readResolvedIp({
      "x-origin-secret": ORIGIN_SECRET,
      "x-vercel-forwarded-for": VISITOR_IP,
    });

    expect(response.body.ip).not.toBe(VISITOR_IP);
  });

  it("ignores a value that is not an ip address", async () => {
    const response = await readResolvedIp({
      "x-origin-secret": ORIGIN_SECRET,
      "x-vercel-forwarded-for": "not-an-address",
    });

    expect(response.body.ip).not.toBe("not-an-address");
  });
});

describe("resolveHandshakeClientIp", () => {
  const PROXY_ADDRESS = "172.18.0.2";

  const resolveFrom = (headers: Record<string, string>) =>
    resolveHandshakeClientIp({ headers, address: PROXY_ADDRESS });

  beforeEach(() => {
    mockedEnv.ORIGIN_SECRET = ORIGIN_SECRET;
  });

  it("takes the address the one trusted proxy appended last", () => {
    expect(resolveFrom({ "x-forwarded-for": `10.0.0.1, ${VISITOR_IP}` })).toBe(VISITOR_IP);
  });

  it("prefers the visitor address vouched for by our edge secret", () => {
    const headers = {
      "x-origin-secret": ORIGIN_SECRET,
      "x-vercel-forwarded-for": VISITOR_IP,
      "x-forwarded-for": "76.76.21.21",
    };

    expect(resolveFrom(headers)).toBe(VISITOR_IP);
  });

  it("ignores the edge visitor header without the secret", () => {
    expect(resolveFrom({ "x-vercel-forwarded-for": VISITOR_IP })).toBe(PROXY_ADDRESS);
  });

  it("falls back to the connection address when nothing usable is forwarded", () => {
    expect(resolveFrom({})).toBe(PROXY_ADDRESS);
    expect(resolveFrom({ "x-forwarded-for": "not-an-address" })).toBe(PROXY_ADDRESS);
  });

  it("agrees with the address Express resolves behind one proxy", async () => {
    const forwardedFor = `10.0.0.1, ${VISITOR_IP}`;
    const app = express();
    app.set("trust proxy", TRUSTED_PROXY_HOPS);
    app.get("/", (req, res) => {
      res.json({ ip: req.ip });
    });

    const response = await request(app).get("/").set("x-forwarded-for", forwardedFor);

    expect(resolveFrom({ "x-forwarded-for": forwardedFor })).toBe(response.body.ip);
  });
});

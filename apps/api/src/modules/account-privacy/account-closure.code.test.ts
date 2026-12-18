import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  EMAILED_CODE_MAX_ATTEMPTS,
  EMAILED_CODE_RESEND_COOLDOWN_SECONDS,
  EMAILED_CODE_TTL_SECONDS,
} from "#constants/emailed-code.constants.js";

import {
  assertClosureCodeValid,
  discardUsedClosureCode,
  issueClosureCode,
  withdrawIssuedClosureCode,
} from "./account-closure.code.js";

const USER_ID = "user-1";
const COOLDOWN_SECONDS_LEFT = 42;

const { store, redisMock } = vi.hoisted(() => {
  const store = new Map<string, string>();
  const redisMock = {
    set: vi.fn(async (key: string, value: string, ...options: (string | number)[]) => {
      if (options.includes("NX") && store.has(key)) return null;
      store.set(key, value);
      return "OK";
    }),
    get: vi.fn(async (key: string) => store.get(key) ?? null),
    del: vi.fn(async (...keys: string[]) => {
      for (const key of keys) store.delete(key);
      return keys.length;
    }),
    ttl: vi.fn(async () => 42),
    incrWithExpiry: vi.fn(async (key: string) => {
      const next = Number(store.get(key) ?? 0) + 1;
      store.set(key, String(next));
      return next;
    }),
  };
  return { store, redisMock };
});

vi.mock("#config/env.config.js", () => ({
  env: { JWT_SECRET: "test-secret-test-secret-test-secret" },
}));
vi.mock("#redis/redis.client.js", () => ({ redis: redisMock }));

beforeEach(() => {
  store.clear();
  vi.clearAllMocks();
});

describe("issueClosureCode", () => {
  it("returns a six-digit code and stores only its hash with the configured lifetime", async () => {
    const code = await issueClosureCode(USER_ID);

    expect(code).toMatch(/^\d{6}$/);
    const storedValues = [...store.values()];
    expect(storedValues).not.toContain(code);
    expect(redisMock.set).toHaveBeenCalledWith(
      expect.stringContaining("emailed-code:account-closure:"),
      expect.any(String),
      "EX",
      EMAILED_CODE_TTL_SECONDS,
    );
  });

  it("refuses a second code until the cooldown has passed", async () => {
    await issueClosureCode(USER_ID);

    await expect(issueClosureCode(USER_ID)).rejects.toMatchObject({
      code: "CLOSURE_CODE_COOLDOWN",
      details: { retryAfterSeconds: COOLDOWN_SECONDS_LEFT },
    });
    expect(redisMock.set).toHaveBeenCalledWith(
      expect.stringContaining("cooldown"),
      "1",
      "EX",
      EMAILED_CODE_RESEND_COOLDOWN_SECONDS,
      "NX",
    );
  });

  it("fails with a generic error when the store is down", async () => {
    redisMock.set.mockRejectedValueOnce(new Error("connection refused"));

    await expect(issueClosureCode(USER_ID)).rejects.toMatchObject({
      code: "CLOSURE_CODE_UNAVAILABLE",
      message: expect.not.stringContaining("connection refused"),
    });
  });
});

describe("assertClosureCodeValid", () => {
  it("accepts the issued code", async () => {
    const code = await issueClosureCode(USER_ID);

    await expect(assertClosureCodeValid(USER_ID, code)).resolves.toBeUndefined();
  });

  it("rejects a wrong code and a code nobody issued", async () => {
    const code = await issueClosureCode(USER_ID);
    const wrongCode = code === "000000" ? "000001" : "000000";

    await expect(assertClosureCodeValid(USER_ID, wrongCode)).rejects.toMatchObject({
      code: "CLOSURE_CODE_INVALID",
    });
    await expect(assertClosureCodeValid("another-user", code)).rejects.toMatchObject({
      code: "CLOSURE_CODE_INVALID",
    });
  });

  it("burns the code on the last allowed attempt, so even the right code fails afterwards", async () => {
    const code = await issueClosureCode(USER_ID);
    const wrongCode = code === "000000" ? "000001" : "000000";

    for (let attempt = 1; attempt < EMAILED_CODE_MAX_ATTEMPTS; attempt += 1) {
      await expect(assertClosureCodeValid(USER_ID, wrongCode)).rejects.toMatchObject({
        code: "CLOSURE_CODE_INVALID",
      });
    }
    await expect(assertClosureCodeValid(USER_ID, wrongCode)).rejects.toMatchObject({
      code: "CLOSURE_CODE_TOO_MANY_ATTEMPTS",
    });
    await expect(assertClosureCodeValid(USER_ID, code)).rejects.toMatchObject({
      code: "CLOSURE_CODE_TOO_MANY_ATTEMPTS",
    });
  });
});

describe("discarding a closure code", () => {
  it("removes the code after use, so it cannot be used twice", async () => {
    const code = await issueClosureCode(USER_ID);

    await discardUsedClosureCode(USER_ID);

    await expect(assertClosureCodeValid(USER_ID, code)).rejects.toMatchObject({
      code: "CLOSURE_CODE_INVALID",
    });
  });

  it("does not fail the request when the store is down after the account closed", async () => {
    redisMock.del.mockRejectedValueOnce(new Error("connection refused"));

    await expect(discardUsedClosureCode(USER_ID)).resolves.toBeUndefined();
  });

  it("clears the cooldown too when a code that never reached the holder is withdrawn", async () => {
    await issueClosureCode(USER_ID);

    await withdrawIssuedClosureCode(USER_ID);

    await expect(issueClosureCode(USER_ID)).resolves.toMatch(/^\d{6}$/);
  });
});

import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  EMAILED_CODE_MAX_ATTEMPTS,
  EMAILED_CODE_RESEND_COOLDOWN_SECONDS,
  EMAILED_CODE_TTL_SECONDS,
} from "#constants/emailed-code.constants.js";
import { EmailedCodePurpose } from "#constants/enums/emailed-code.enum.js";
import { AppError } from "#middlewares/error-handler.js";

import { createEmailedCodeStore } from "./emailed-code-store.utils.js";

const USER_ID = "user-1";
const COOLDOWN_SECONDS_LEFT = 42;
const STATUS_BAD_REQUEST = 400;
const STATUS_TOO_MANY_REQUESTS = 429;
const STATUS_UNAVAILABLE = 503;

const { store, redisMock } = vi.hoisted(() => {
  const store = new Map<string, string>();
  const redisMock = {
    set: vi.fn(async (key: string, value: string, ...options: (string | number)[]) => {
      if (options.includes("NX") && store.has(key)) return null;
      store.set(key, value);
      return "OK";
    }),
    get: vi.fn(async (key: string) => store.get(key) ?? null),
    del: vi.fn(async (...keys: string[]) => keys.filter((key) => store.delete(key)).length),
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

const buildErrors = () => ({
  invalid: () => new AppError("TEST_INVALID", "Invalid.", STATUS_BAD_REQUEST),
  burned: () => new AppError("TEST_BURNED", "Burned.", STATUS_TOO_MANY_REQUESTS),
  cooldown: (retryAfterSeconds: number) =>
    new AppError("TEST_COOLDOWN", "Cooldown.", STATUS_TOO_MANY_REQUESTS, { retryAfterSeconds }),
  unavailable: () => new AppError("TEST_UNAVAILABLE", "Unavailable.", STATUS_UNAVAILABLE),
});

const closureStore = createEmailedCodeStore(EmailedCodePurpose.ACCOUNT_CLOSURE, buildErrors());
const bankDetailsStore = createEmailedCodeStore(
  EmailedCodePurpose.BRAND_BANK_DETAILS,
  buildErrors(),
);

const wrongCodeFor = (code: string) => (code === "000000" ? "000001" : "000000");

beforeEach(() => {
  store.clear();
  vi.clearAllMocks();
});

describe("issue", () => {
  it("returns a six-digit code and stores only its hash, keyed by purpose and user", async () => {
    const code = await bankDetailsStore.issue(USER_ID);

    expect(code).toMatch(/^\d{6}$/);
    expect([...store.values()]).not.toContain(code);
    expect(redisMock.set).toHaveBeenCalledWith(
      `emailed-code:${EmailedCodePurpose.BRAND_BANK_DETAILS}:${USER_ID}`,
      expect.any(String),
      "EX",
      EMAILED_CODE_TTL_SECONDS,
    );
  });

  it("refuses a second code for the same purpose until the cooldown has passed", async () => {
    await bankDetailsStore.issue(USER_ID);

    await expect(bankDetailsStore.issue(USER_ID)).rejects.toMatchObject({
      code: "TEST_COOLDOWN",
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

  it("does not let a cooldown for one purpose block another purpose", async () => {
    await closureStore.issue(USER_ID);

    await expect(bankDetailsStore.issue(USER_ID)).resolves.toMatch(/^\d{6}$/);
  });

  it("fails closed with the purpose's unavailable error when the store is down", async () => {
    redisMock.set.mockRejectedValueOnce(new Error("connection refused"));

    await expect(bankDetailsStore.issue(USER_ID)).rejects.toMatchObject({
      code: "TEST_UNAVAILABLE",
      message: expect.not.stringContaining("connection refused"),
    });
  });
});

describe("assertValid", () => {
  it("accepts the issued code", async () => {
    const code = await bankDetailsStore.issue(USER_ID);

    await expect(bankDetailsStore.assertValid(USER_ID, code)).resolves.toBeUndefined();
  });

  it("rejects a wrong code, and a code issued to another user", async () => {
    const code = await bankDetailsStore.issue(USER_ID);

    await expect(bankDetailsStore.assertValid(USER_ID, wrongCodeFor(code))).rejects.toMatchObject({
      code: "TEST_INVALID",
    });
    await expect(bankDetailsStore.assertValid("another-user", code)).rejects.toMatchObject({
      code: "TEST_INVALID",
    });
  });

  it("rejects a code issued for a different purpose", async () => {
    const closureCode = await closureStore.issue(USER_ID);
    const bankDetailsCode = await bankDetailsStore.issue(USER_ID);

    await expect(bankDetailsStore.assertValid(USER_ID, closureCode)).rejects.toMatchObject({
      code: "TEST_INVALID",
    });
    await expect(closureStore.assertValid(USER_ID, bankDetailsCode)).rejects.toMatchObject({
      code: "TEST_INVALID",
    });
  });

  it("rejects a code whose stored hash was written under another purpose", async () => {
    const closureCode = await closureStore.issue(USER_ID);
    store.set(
      `emailed-code:${EmailedCodePurpose.BRAND_BANK_DETAILS}:${USER_ID}`,
      store.get(`emailed-code:${EmailedCodePurpose.ACCOUNT_CLOSURE}:${USER_ID}`) ?? "",
    );

    await expect(bankDetailsStore.assertValid(USER_ID, closureCode)).rejects.toMatchObject({
      code: "TEST_INVALID",
    });
  });

  it("rejects when nothing was issued or the code expired", async () => {
    await expect(bankDetailsStore.assertValid(USER_ID, "123456")).rejects.toMatchObject({
      code: "TEST_INVALID",
    });
  });

  it("burns the code on the last allowed attempt, so even the right code fails afterwards", async () => {
    const code = await bankDetailsStore.issue(USER_ID);

    for (let attempt = 1; attempt < EMAILED_CODE_MAX_ATTEMPTS; attempt += 1) {
      await expect(bankDetailsStore.assertValid(USER_ID, wrongCodeFor(code))).rejects.toMatchObject(
        { code: "TEST_INVALID" },
      );
    }
    await expect(bankDetailsStore.assertValid(USER_ID, wrongCodeFor(code))).rejects.toMatchObject({
      code: "TEST_BURNED",
    });
    await expect(bankDetailsStore.assertValid(USER_ID, code)).rejects.toMatchObject({
      code: "TEST_BURNED",
    });
  });

  it("counts attempts separately for each purpose", async () => {
    const closureCode = await closureStore.issue(USER_ID);
    await bankDetailsStore.issue(USER_ID);

    for (let attempt = 1; attempt < EMAILED_CODE_MAX_ATTEMPTS; attempt += 1) {
      await expect(
        bankDetailsStore.assertValid(USER_ID, wrongCodeFor(closureCode)),
      ).rejects.toMatchObject({ code: "TEST_INVALID" });
    }

    await expect(closureStore.assertValid(USER_ID, closureCode)).resolves.toBeUndefined();
  });

  it("fails closed when the store is down", async () => {
    redisMock.incrWithExpiry.mockRejectedValueOnce(new Error("connection refused"));

    await expect(bankDetailsStore.assertValid(USER_ID, "123456")).rejects.toMatchObject({
      code: "TEST_UNAVAILABLE",
    });
  });
});

describe("claimValid", () => {
  it("accepts the issued code once and refuses it afterwards", async () => {
    const code = await bankDetailsStore.issue(USER_ID);

    await expect(bankDetailsStore.claimValid(USER_ID, code)).resolves.toBeUndefined();
    await expect(bankDetailsStore.claimValid(USER_ID, code)).rejects.toMatchObject({
      code: "TEST_INVALID",
    });
  });

  it("lets only one of two simultaneous requests with the same code through", async () => {
    const code = await bankDetailsStore.issue(USER_ID);

    const outcomes = await Promise.allSettled([
      bankDetailsStore.claimValid(USER_ID, code),
      bankDetailsStore.claimValid(USER_ID, code),
    ]);

    expect(outcomes.filter(({ status }) => status === "fulfilled")).toHaveLength(1);
  });

  it("does not spend the code on a wrong guess", async () => {
    const code = await bankDetailsStore.issue(USER_ID);

    await expect(bankDetailsStore.claimValid(USER_ID, wrongCodeFor(code))).rejects.toMatchObject({
      code: "TEST_INVALID",
    });
    await expect(bankDetailsStore.claimValid(USER_ID, code)).resolves.toBeUndefined();
  });
});

describe("discardUsed", () => {
  it("removes the code after use, so it cannot be used twice", async () => {
    const code = await bankDetailsStore.issue(USER_ID);

    await bankDetailsStore.discardUsed(USER_ID);

    await expect(bankDetailsStore.assertValid(USER_ID, code)).rejects.toMatchObject({
      code: "TEST_INVALID",
    });
  });

  it("does not fail the request when the store is down after the change was made", async () => {
    redisMock.del.mockRejectedValueOnce(new Error("connection refused"));

    await expect(bankDetailsStore.discardUsed(USER_ID)).resolves.toBeUndefined();
  });
});

describe("withdrawIssued", () => {
  it("clears the cooldown too when a code that never reached the holder is withdrawn", async () => {
    await bankDetailsStore.issue(USER_ID);

    await bankDetailsStore.withdrawIssued(USER_ID);

    await expect(bankDetailsStore.issue(USER_ID)).resolves.toMatch(/^\d{6}$/);
  });
});

import { describe, expect, it } from "vitest";

import {
  EMAILED_CODE_COOLDOWN_SECONDS,
  keepOnlyCodeDigits,
  readRetryAfterSeconds,
} from "./emailedCode";

describe("keepOnlyCodeDigits", () => {
  it("drops everything that is not a digit and stops at six digits", () => {
    expect(keepOnlyCodeDigits("12 34-ab56789")).toBe("123456");
    expect(keepOnlyCodeDigits("")).toBe("");
  });
});

describe("readRetryAfterSeconds", () => {
  it("reads the wait the server asked for, rounded up", () => {
    expect(readRetryAfterSeconds({ retryAfterSeconds: 41.2 })).toBe(42);
  });

  it("falls back to the standard wait for missing or odd details", () => {
    expect(readRetryAfterSeconds(undefined)).toBe(EMAILED_CODE_COOLDOWN_SECONDS);
    expect(readRetryAfterSeconds({ retryAfterSeconds: "soon" })).toBe(
      EMAILED_CODE_COOLDOWN_SECONDS,
    );
    expect(readRetryAfterSeconds({ retryAfterSeconds: 0 })).toBe(EMAILED_CODE_COOLDOWN_SECONDS);
  });
});

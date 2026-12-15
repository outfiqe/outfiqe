import { describe, expect, it } from "vitest";

import {
  CLOSURE_CODE_COOLDOWN_SECONDS,
  isClosureCodeErrorCode,
  keepOnlyCodeDigits,
  readRetryAfterSeconds,
} from "./closureCode";

describe("keepOnlyCodeDigits", () => {
  it("drops everything that is not a digit and stops at six digits", () => {
    expect(keepOnlyCodeDigits("12 34-ab56789")).toBe("123456");
    expect(keepOnlyCodeDigits("")).toBe("");
  });
});

describe("isClosureCodeErrorCode", () => {
  it("recognises the code errors and nothing else", () => {
    expect(isClosureCodeErrorCode("CLOSURE_CODE_INVALID")).toBe(true);
    expect(isClosureCodeErrorCode("CLOSURE_BLOCKED")).toBe(false);
    expect(isClosureCodeErrorCode(undefined)).toBe(false);
  });
});

describe("readRetryAfterSeconds", () => {
  it("reads the wait the server asked for, rounded up", () => {
    expect(readRetryAfterSeconds({ retryAfterSeconds: 41.2 })).toBe(42);
  });

  it("falls back to the standard wait for missing or odd details", () => {
    expect(readRetryAfterSeconds(undefined)).toBe(CLOSURE_CODE_COOLDOWN_SECONDS);
    expect(readRetryAfterSeconds({ retryAfterSeconds: "soon" })).toBe(
      CLOSURE_CODE_COOLDOWN_SECONDS,
    );
    expect(readRetryAfterSeconds({ retryAfterSeconds: 0 })).toBe(CLOSURE_CODE_COOLDOWN_SECONDS);
  });
});

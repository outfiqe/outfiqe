import { describe, expect, it } from "vitest";

import {
  generateClosureCode,
  hashClosureCode,
  isMatchingClosureCodeHash,
} from "./account-closure.code.utils.js";
import { CLOSURE_CODE_LENGTH } from "./account-privacy.constants.js";

const USER_ID = "user-1";
const SECRET = "test-secret";
const CODE_SAMPLES = 200;

describe("generateClosureCode", () => {
  it("always returns a zero-padded numeric code of the configured length", () => {
    for (let sample = 0; sample < CODE_SAMPLES; sample += 1) {
      expect(generateClosureCode()).toMatch(new RegExp(`^\\d{${CLOSURE_CODE_LENGTH}}$`));
    }
  });
});

describe("hashClosureCode", () => {
  it("is stable for the same user, code and secret and never contains the code", () => {
    const hash = hashClosureCode(USER_ID, "123456", SECRET);

    expect(hash).toBe(hashClosureCode(USER_ID, "123456", SECRET));
    expect(hash).not.toContain("123456");
  });

  it("differs by user, code and secret", () => {
    const hash = hashClosureCode(USER_ID, "123456", SECRET);

    expect(hashClosureCode("user-2", "123456", SECRET)).not.toBe(hash);
    expect(hashClosureCode(USER_ID, "654321", SECRET)).not.toBe(hash);
    expect(hashClosureCode(USER_ID, "123456", "other-secret")).not.toBe(hash);
  });
});

describe("isMatchingClosureCodeHash", () => {
  it("matches equal hashes and rejects different or differently sized ones", () => {
    const hash = hashClosureCode(USER_ID, "123456", SECRET);

    expect(isMatchingClosureCodeHash(hash, hash)).toBe(true);
    expect(isMatchingClosureCodeHash(hashClosureCode(USER_ID, "000000", SECRET), hash)).toBe(false);
    expect(isMatchingClosureCodeHash("short", hash)).toBe(false);
  });
});

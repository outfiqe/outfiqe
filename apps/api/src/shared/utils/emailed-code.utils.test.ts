import { describe, expect, it } from "vitest";

import { EMAILED_CODE_LENGTH } from "#constants/emailed-code.constants.js";
import { EmailedCodePurpose } from "#constants/enums/emailed-code.enum.js";

import {
  generateEmailedCode,
  hashEmailedCode,
  isMatchingEmailedCodeHash,
} from "./emailed-code.utils.js";

const USER_ID = "user-1";
const SECRET = "test-secret";
const CODE_SAMPLES = 200;
const PURPOSE = EmailedCodePurpose.ACCOUNT_CLOSURE;

describe("generateEmailedCode", () => {
  it("always returns a zero-padded numeric code of the configured length", () => {
    for (let sample = 0; sample < CODE_SAMPLES; sample += 1) {
      expect(generateEmailedCode()).toMatch(new RegExp(`^\\d{${EMAILED_CODE_LENGTH}}$`));
    }
  });
});

describe("hashEmailedCode", () => {
  it("is stable for the same purpose, user, code and secret and never contains the code", () => {
    const hash = hashEmailedCode(PURPOSE, USER_ID, "123456", SECRET);

    expect(hash).toBe(hashEmailedCode(PURPOSE, USER_ID, "123456", SECRET));
    expect(hash).not.toContain("123456");
  });

  it("differs by purpose, user, code and secret", () => {
    const hash = hashEmailedCode(PURPOSE, USER_ID, "123456", SECRET);

    expect(
      hashEmailedCode(EmailedCodePurpose.BRAND_BANK_DETAILS, USER_ID, "123456", SECRET),
    ).not.toBe(hash);
    expect(hashEmailedCode(PURPOSE, "user-2", "123456", SECRET)).not.toBe(hash);
    expect(hashEmailedCode(PURPOSE, USER_ID, "654321", SECRET)).not.toBe(hash);
    expect(hashEmailedCode(PURPOSE, USER_ID, "123456", "other-secret")).not.toBe(hash);
  });
});

describe("isMatchingEmailedCodeHash", () => {
  it("matches equal hashes and rejects different or differently sized ones", () => {
    const hash = hashEmailedCode(PURPOSE, USER_ID, "123456", SECRET);

    expect(isMatchingEmailedCodeHash(hash, hash)).toBe(true);
    expect(
      isMatchingEmailedCodeHash(hashEmailedCode(PURPOSE, USER_ID, "000000", SECRET), hash),
    ).toBe(false);
    expect(isMatchingEmailedCodeHash("short", hash)).toBe(false);
  });
});

import { describe, expect, it } from "vitest";

import { CLOSURE_PAYOUT_LINK_TOKEN_BYTES } from "./account-privacy.constants.js";
import {
  generateClosurePayoutLinkToken,
  hashClosurePayoutLinkToken,
} from "./closure-payout-link.token.js";

const SHA256_HEX_LENGTH = 64;
const BASE64URL_PATTERN = /^[A-Za-z0-9_-]+$/;
const GENERATED_TOKEN_COUNT = 50;

describe("generateClosurePayoutLinkToken", () => {
  it("returns a url-safe token that decodes to the configured number of random bytes", () => {
    const token = generateClosurePayoutLinkToken();

    expect(token).toMatch(BASE64URL_PATTERN);
    expect(Buffer.from(token, "base64url")).toHaveLength(CLOSURE_PAYOUT_LINK_TOKEN_BYTES);
  });

  it("never repeats a token", () => {
    const tokens = new Set(
      Array.from({ length: GENERATED_TOKEN_COUNT }, generateClosurePayoutLinkToken),
    );

    expect(tokens.size).toBe(GENERATED_TOKEN_COUNT);
  });
});

describe("hashClosurePayoutLinkToken", () => {
  it("is a deterministic sha256 hex digest that does not contain the token", () => {
    const token = generateClosurePayoutLinkToken();
    const tokenHash = hashClosurePayoutLinkToken(token);

    expect(tokenHash).toBe(hashClosurePayoutLinkToken(token));
    expect(tokenHash).toHaveLength(SHA256_HEX_LENGTH);
    expect(tokenHash).not.toContain(token);
  });

  it("gives different tokens different hashes", () => {
    expect(hashClosurePayoutLinkToken("first-token")).not.toBe(
      hashClosurePayoutLinkToken("second-token"),
    );
  });
});

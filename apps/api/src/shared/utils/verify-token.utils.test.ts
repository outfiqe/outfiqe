import { describe, expect, it, vi } from "vitest";

vi.mock("#config/token.config.js", () => ({ TOKEN: {} }));

const { isAccessTokenPayload } = await import("./verify-token.utils.js");

describe("isAccessTokenPayload", () => {
  it("accepts a payload with a subject and no purpose claim", () => {
    expect(isAccessTokenPayload({ sub: "user-1", role: "CUSTOMER" })).toBe(true);
  });

  it("rejects any payload carrying a purpose claim, even one with a role", () => {
    expect(
      isAccessTokenPayload({ sub: "user-1", role: "CUSTOMER", purpose: "PASSWORD_RESET" }),
    ).toBe(false);
    expect(isAccessTokenPayload({ sub: "user-1", purpose: "" })).toBe(false);
  });

  it("rejects a string payload and a payload without a subject", () => {
    expect(isAccessTokenPayload("user-1")).toBe(false);
    expect(isAccessTokenPayload({ role: "CUSTOMER" })).toBe(false);
  });
});

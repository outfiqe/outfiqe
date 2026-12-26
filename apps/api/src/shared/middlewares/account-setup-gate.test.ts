import { describe, expect, it } from "vitest";

import { accountSetupRequiredError, isBlockedByAccountSetup } from "./account-setup-gate.js";

describe("isBlockedByAccountSetup", () => {
  it("never blocks a token without the claim", () => {
    expect(isBlockedByAccountSetup(undefined, "POST", "/api/cart/items")).toBe(false);
    expect(isBlockedByAccountSetup(false, "POST", "/api/cart/items")).toBe(false);
  });

  it.each([
    ["GET", "/api/auth/me"],
    ["POST", "/api/auth/account-setup"],
    ["GET", "/api/policies/me/status"],
    ["GET", "/api/policies/me/acceptances"],
    ["GET", "/api/users/handle-availability"],
    ["GET", "/api/account/data-export"],
    ["GET", "/api/account/closure-options"],
    ["GET", "/api/account/closure-request"],
    ["POST", "/api/account/closure-code"],
    ["POST", "/api/account/closure-request"],
    ["DELETE", "/api/account/closure-request"],
  ])("lets %s %s through", (method, path) => {
    expect(isBlockedByAccountSetup(true, method, path)).toBe(false);
  });

  it.each([
    ["GET", "/api/cart"],
    ["POST", "/api/creator-looks/1/like"],
    ["PATCH", "/api/users/me"],
    ["POST", "/api/auth/change-password"],
    ["PATCH", "/api/auth/me"],
    ["GET", "/api/auth/me/"],
    ["GET", "/api/auth/ME"],
    ["GET", "/api/auth/me/extra"],
    ["POST", "/api/policies/me/status"],
    ["POST", "/api/policies/me/acceptances"],
    ["PUT", "/api/account/closure-request"],
    ["POST", "/api/account/reopen/anything"],
  ])("blocks %s %s", (method, path) => {
    expect(isBlockedByAccountSetup(true, method, path)).toBe(true);
  });
});

describe("accountSetupRequiredError", () => {
  it("is a generic 403 with its own code", () => {
    const error = accountSetupRequiredError();

    expect(error.status).toBe(403);
    expect(error.code).toBe("ACCOUNT_SETUP_REQUIRED");
  });
});

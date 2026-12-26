import { describe, expect, it } from "vitest";

import {
  buildAccountSetupPath,
  isAvailableDuringAccountSetup,
  resolveAccountSetupDestination,
} from "./accountSetupPaths";

describe("isAvailableDuringAccountSetup", () => {
  it.each(["/welcome", "/legal", "/legal/terms-of-use", "/auth/oauth-callback", "/login"])(
    "lets %s load",
    (pathname) => {
      expect(isAvailableDuringAccountSetup(pathname)).toBe(true);
    },
  );

  it.each(["/", "/cart", "/overview", "/welcomes", "/legalese", "/creator/ava"])(
    "redirects %s to setup",
    (pathname) => {
      expect(isAvailableDuringAccountSetup(pathname)).toBe(false);
    },
  );
});

describe("buildAccountSetupPath", () => {
  it("keeps a safe return path as the next destination", () => {
    expect(buildAccountSetupPath("/cart?step=2")).toBe("/welcome?next=%2Fcart%3Fstep%3D2");
  });

  it.each(["https://evil.example/phish", "//evil.example", "javascript:alert(1)", "/welcome"])(
    "drops %s",
    (returnPath) => {
      expect(buildAccountSetupPath(returnPath)).toBe("/welcome");
    },
  );
});

describe("resolveAccountSetupDestination", () => {
  it("returns a safe same-origin path", () => {
    expect(resolveAccountSetupDestination("/checkout")).toBe("/checkout");
  });

  it.each([null, undefined, "", "https://evil.example", "//evil.example", "/welcome"])(
    "falls back to home for %s",
    (requestedNext) => {
      expect(resolveAccountSetupDestination(requestedNext)).toBe("/");
    },
  );
});

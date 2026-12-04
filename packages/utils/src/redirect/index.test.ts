import { describe, expect, it } from "vitest";

import { isSameOriginRelativePath } from "./index";

describe("isSameOriginRelativePath", () => {
  it.each([
    "/",
    "/dashboard",
    "/dashboard/settings?tab=security#sessions",
    "/search?q=red%20dress",
    "/%09/evil.example",
  ])("accepts the same-origin path %j", (candidate) => {
    expect(isSameOriginRelativePath(candidate)).toBe(true);
  });

  it.each([
    "",
    "dashboard",
    "https://evil.example/steal",
    "javascript:alert(1)",
    "//evil.example",
    "/\\evil.example",
    "/dashboard\\settings",
    "/\t/evil.example",
    "/\n/evil.example",
    "/\r/evil.example",
    "\t//evil.example",
    "/dashboard\u0000",
    "/dashboard\u007f",
    "/..//evil.example",
    "/%2e%2e//evil.example",
  ])("rejects %j", (candidate) => {
    expect(isSameOriginRelativePath(candidate)).toBe(false);
  });
});

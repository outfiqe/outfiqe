import { describe, expect, it } from "vitest";

import { buildTenantOrigin, extractTenantSubdomain, isTenantHost } from "./index";

const BASE_DOMAIN = "outfiqe.com";

describe("extractTenantSubdomain", () => {
  it("returns the subdomain of the base domain", () => {
    expect(extractTenantSubdomain("studio.outfiqe.com", BASE_DOMAIN)).toBe("studio");
  });

  it("ignores the port and letter case", () => {
    expect(extractTenantSubdomain("Studio.Outfiqe.com:3000", BASE_DOMAIN)).toBe("studio");
  });

  it("returns null for the apex domain", () => {
    expect(extractTenantSubdomain("outfiqe.com", BASE_DOMAIN)).toBeNull();
  });

  it("returns null for another domain", () => {
    expect(extractTenantSubdomain("studio.example.com", BASE_DOMAIN)).toBeNull();
  });

  it("returns null for a reserved subdomain", () => {
    expect(extractTenantSubdomain("www.outfiqe.com", BASE_DOMAIN)).toBeNull();
  });

  it("returns null for an invalid subdomain label", () => {
    expect(extractTenantSubdomain("-bad-.outfiqe.com", BASE_DOMAIN)).toBeNull();
  });
});

describe("isTenantHost", () => {
  it("is true on a tenant subdomain", () => {
    expect(isTenantHost("studio.outfiqe.com", BASE_DOMAIN)).toBe(true);
  });

  it("is false on the apex domain", () => {
    expect(isTenantHost("outfiqe.com", BASE_DOMAIN)).toBe(false);
  });
});

describe("buildTenantOrigin", () => {
  it("builds a tenant address on the given protocol", () => {
    expect(buildTenantOrigin("studio", BASE_DOMAIN, { protocol: "https:", port: "" })).toBe(
      "https://studio.outfiqe.com",
    );
  });

  it("keeps the port when there is one", () => {
    expect(buildTenantOrigin("studio", "localhost", { protocol: "http:", port: "3000" })).toBe(
      "http://studio.localhost:3000",
    );
  });
});

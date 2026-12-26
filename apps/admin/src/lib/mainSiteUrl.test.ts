import { beforeEach, describe, expect, it, vi } from "vitest";

const isOnTenantHostMock = vi.fn();

vi.mock("./tenantHost", () => ({
  isOnTenantHost: () => isOnTenantHostMock(),
}));

import {
  buildBrandCompliancePageUrl,
  buildBrandPublicPageUrl,
  buildPublicCreatorUrl,
  buildPublicLookUrl,
  buildPublicProductUrl,
} from "./mainSiteUrl";

describe("buildBrandPublicPageUrl", () => {
  beforeEach(() => {
    isOnTenantHostMock.mockReset();
  });

  it("uses the current address on a tenant host, where the main site is served too", () => {
    isOnTenantHostMock.mockReturnValue(true);

    expect(buildBrandPublicPageUrl("brand-1")).toBe(`${window.location.origin}/brand/brand-1`);
  });

  it("uses the configured main site address anywhere else", () => {
    isOnTenantHostMock.mockReturnValue(false);

    expect(buildBrandPublicPageUrl("brand-1")).toBe(
      `${import.meta.env.VITE_WEB_URL ?? "http://localhost:3000"}/brand/brand-1`,
    );
  });

  it("escapes the brand id", () => {
    isOnTenantHostMock.mockReturnValue(true);

    expect(buildBrandPublicPageUrl("a/b")).toBe(`${window.location.origin}/brand/a%2Fb`);
  });
});

describe("buildBrandCompliancePageUrl", () => {
  it("points at the business details page of the main site", () => {
    isOnTenantHostMock.mockReturnValue(true);

    expect(buildBrandCompliancePageUrl()).toBe(`${window.location.origin}/compliance`);
  });
});

describe("public main site pages", () => {
  it("builds the product, creator and look pages", () => {
    isOnTenantHostMock.mockReturnValue(true);

    expect(buildPublicProductUrl("p-1")).toBe(`${window.location.origin}/product/p-1`);
    expect(buildPublicCreatorUrl("asha")).toBe(`${window.location.origin}/creator/asha`);
    expect(buildPublicLookUrl("asha", "look-1")).toBe(
      `${window.location.origin}/creator/asha?look=look-1`,
    );
  });
});

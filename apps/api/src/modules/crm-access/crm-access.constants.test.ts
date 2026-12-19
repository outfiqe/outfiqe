import { describe, expect, it } from "vitest";

import {
  BRAND_PERMISSION_KEYS,
  BRAND_WORKSPACE_ROLE_NAME,
  BRAND_WORKSPACE_ROLE_PERMISSIONS,
  BRAND_WORKSPACE_SELECTABLE_PERMISSION_KEYS,
  BUILT_IN_ROLE_PERMISSIONS,
  PERMISSION_CATALOG,
  SELECTABLE_ROLE_PERMISSION_KEYS,
} from "./crm-access.constants.js";

const catalogKeys = PERMISSION_CATALOG.map(({ key }) => key);

describe("brand workspace permissions", () => {
  it("lists every staff-grantable brand key in the permission catalog", () => {
    expect([...BRAND_PERMISSION_KEYS].sort()).toEqual(
      [
        "activity_log:view",
        "earnings:view",
        "orders:handle",
        "orders:view",
        "outfit_offers:manage",
        "overview:view",
        "pickup_locations:manage",
        "prices:manage",
        "products:create",
        "products:edit",
        "products:view",
        "returns:handle",
        "stock:manage",
        "tag_reviews:manage",
      ].sort(),
    );
    for (const brandKey of BRAND_PERMISSION_KEYS) expect(catalogKeys).toContain(brandKey);
  });

  it("keeps brand keys out of the keys every other workspace can grant", () => {
    for (const brandKey of BRAND_PERMISSION_KEYS) {
      expect(SELECTABLE_ROLE_PERMISSION_KEYS).not.toContain(brandKey);
      expect(BRAND_WORKSPACE_SELECTABLE_PERMISSION_KEYS).toContain(brandKey);
    }
    expect(BUILT_IN_ROLE_PERMISSIONS.Admin).toEqual(SELECTABLE_ROLE_PERMISSION_KEYS);
  });

  it("only gives ready-made roles keys that exist in the catalog", () => {
    for (const permissionKeys of Object.values(BRAND_WORKSPACE_ROLE_PERMISSIONS)) {
      for (const permissionKey of permissionKeys) expect(catalogKeys).toContain(permissionKey);
    }
  });

  it("gives the manager every brand key and the catalogue editor no price control", () => {
    expect(BRAND_WORKSPACE_ROLE_PERMISSIONS[BRAND_WORKSPACE_ROLE_NAME.MANAGER]).toEqual(
      expect.arrayContaining([...BRAND_PERMISSION_KEYS]),
    );
    expect(
      BRAND_WORKSPACE_ROLE_PERMISSIONS[BRAND_WORKSPACE_ROLE_NAME.CATALOGUE_EDITOR],
    ).not.toContain("prices:manage");
  });

  it("lets only roles that build the catalogue create products", () => {
    const rolesThatCreateProducts = Object.entries(BRAND_WORKSPACE_ROLE_PERMISSIONS)
      .filter(([, permissionKeys]) => permissionKeys.includes("products:create"))
      .map(([roleName]) => roleName);

    expect(rolesThatCreateProducts.sort()).toEqual(
      [BRAND_WORKSPACE_ROLE_NAME.MANAGER, BRAND_WORKSPACE_ROLE_NAME.CATALOGUE_EDITOR].sort(),
    );
  });

  it("limits the viewer to view permissions", () => {
    for (const permissionKey of BRAND_WORKSPACE_ROLE_PERMISSIONS[
      BRAND_WORKSPACE_ROLE_NAME.VIEWER
    ]) {
      expect(permissionKey.endsWith(":view") || permissionKey.endsWith(":read")).toBe(true);
    }
  });

  it("lets every ready-made role read its own workspace, which the workspace app needs to load", () => {
    for (const permissionKeys of Object.values(BRAND_WORKSPACE_ROLE_PERMISSIONS)) {
      expect(permissionKeys).toContain("org:read");
    }
  });
});

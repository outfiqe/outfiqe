import { describe, expect, it } from "vitest";

import {
  buildBrandRolePermissionKeys,
  groupBrandPermissionAreas,
  listRoleAreaLabels,
  selectBrandPermissionKeys,
} from "./brandRoleBuilder.utils";

const permission = (key: string) => ({ key, label: key, group: "Brand workspace" });

describe("groupBrandPermissionAreas", () => {
  it("groups brand permissions by area in the catalogue order", () => {
    const groups = groupBrandPermissionAreas([
      permission("orders:handle"),
      permission("products:edit"),
      permission("products:create"),
      permission("products:view"),
      permission("orders:view"),
    ]);

    expect(groups.map(({ area }) => area.label)).toEqual(["Products", "Orders"]);
    expect(groups[0]?.permissions.map(({ key }) => key)).toEqual([
      "products:view",
      "products:create",
      "products:edit",
    ]);
    expect(groups[1]?.permissions.map(({ key }) => key)).toEqual(["orders:view", "orders:handle"]);
  });

  it("leaves out permissions that belong to no brand area", () => {
    expect(
      groupBrandPermissionAreas([permission("deals:write"), permission("billing:read")]),
    ).toEqual([]);
  });
});

describe("selectBrandPermissionKeys", () => {
  it("keeps only brand keys", () => {
    expect(selectBrandPermissionKeys(["org:read", "stock:manage", "deals:read"])).toEqual([
      "stock:manage",
    ]);
  });
});

describe("listRoleAreaLabels", () => {
  it("names each area the role touches once", () => {
    expect(listRoleAreaLabels(["products:view", "products:edit", "returns:handle"])).toEqual([
      "Products",
      "Returns",
    ]);
  });

  it("is empty for a role without brand permissions", () => {
    expect(listRoleAreaLabels(["org:read"])).toEqual([]);
  });
});

describe("buildBrandRolePermissionKeys", () => {
  it("always grants workspace access alongside the chosen brand permissions", () => {
    expect(buildBrandRolePermissionKeys(["orders:view"], [])).toEqual(["org:read", "orders:view"]);
  });

  it("keeps non-brand permissions the role already holds and drops unticked brand ones", () => {
    expect(
      buildBrandRolePermissionKeys(["orders:view"], ["org:read", "tickets:read", "stock:manage"]),
    ).toEqual(["org:read", "tickets:read", "orders:view"]);
  });
});

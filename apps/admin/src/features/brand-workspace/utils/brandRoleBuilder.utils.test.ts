import { describe, expect, it } from "vitest";

import {
  buildBrandRolePermissionKeys,
  groupBrandPermissionSections,
  listRoleAreaLabels,
  selectRoleFormPermissionKeys,
  toggleRolePermissionKey,
} from "./brandRoleBuilder.utils";

const permission = (key: string) => ({ key, label: key, group: "Brand workspace" });

describe("groupBrandPermissionSections", () => {
  it("groups permissions by heading and area in the catalogue order", () => {
    const sections = groupBrandPermissionSections([
      permission("deals:write"),
      permission("orders:handle"),
      permission("products:edit"),
      permission("products:create"),
      permission("products:view"),
      permission("orders:view"),
      permission("billing:read"),
    ]);

    expect(sections.map(({ heading }) => heading)).toEqual(["Brand", "CRM"]);
    const [brand, crm] = sections;
    expect(brand?.areaGroups.map(({ area }) => area.label)).toEqual(["Products", "Orders"]);
    expect(brand?.areaGroups[0]?.permissions.map(({ key }) => key)).toEqual([
      "products:view",
      "products:create",
      "products:edit",
    ]);
    expect(crm?.areaGroups.map(({ area }) => area.label)).toEqual(["Sales board", "Billing"]);
    expect(crm?.note).toContain("CRM add-on");
  });

  it("leaves out owner-only permissions and empty headings", () => {
    expect(
      groupBrandPermissionSections([
        permission("roles:manage"),
        permission("members:manage"),
        permission("org:update"),
        permission("org:transfer_ownership"),
        permission("billing:manage"),
      ]),
    ).toEqual([]);
  });
});

describe("selectRoleFormPermissionKeys", () => {
  it("keeps only the keys the form offers", () => {
    expect(
      selectRoleFormPermissionKeys(["org:read", "stock:manage", "deals:read", "roles:read"]),
    ).toEqual(["stock:manage", "deals:read"]);
  });
});

describe("toggleRolePermissionKey", () => {
  const offeredKeys = new Set(["products:view", "deals:read", "deals:write", "stock:manage"]);

  it.each([
    ["stock:manage", ["products:view", "stock:manage"]],
    ["deals:write", ["deals:read", "deals:write"]],
    ["deals:read", ["deals:read"]],
  ])("ticks the view key that %s needs", (toggledKey, expectedKeys) => {
    expect(toggleRolePermissionKey([], toggledKey, offeredKeys)).toEqual(expectedKeys);
  });

  it("does not add a view key the form does not offer", () => {
    expect(toggleRolePermissionKey([], "orders:handle", offeredKeys)).toEqual(["orders:handle"]);
  });

  it("unticks the keys that need the view key along with it", () => {
    expect(
      toggleRolePermissionKey(
        ["deals:read", "deals:write", "stock:manage"],
        "deals:read",
        offeredKeys,
      ),
    ).toEqual(["stock:manage"]);
  });
});

describe("listRoleAreaLabels", () => {
  it("names each area the role touches once", () => {
    expect(listRoleAreaLabels(["products:view", "products:edit", "returns:handle"])).toEqual([
      "Products",
      "Returns",
    ]);
  });

  it("names CRM areas after the brand ones", () => {
    expect(listRoleAreaLabels(["tickets:read", "orders:view"])).toEqual([
      "Orders",
      "Support tickets",
    ]);
  });

  it("is empty for a role without any listed permissions", () => {
    expect(listRoleAreaLabels(["org:read"])).toEqual([]);
  });
});

describe("buildBrandRolePermissionKeys", () => {
  it("always grants workspace access alongside the chosen brand permissions", () => {
    expect(buildBrandRolePermissionKeys(["orders:view"], [])).toEqual(["org:read", "orders:view"]);
  });

  it("keeps permissions outside the form and drops unticked brand and CRM ones", () => {
    expect(
      buildBrandRolePermissionKeys(
        ["orders:view"],
        ["org:read", "members:read", "tickets:read", "stock:manage"],
      ),
    ).toEqual(["org:read", "members:read", "orders:view"]);
  });
});

describe("sales board permissions", () => {
  const offeredKeys = new Set(["pipeline:read", "deals:read", "deals:write"]);

  it("adds the board and view permissions that editing opportunities needs", () => {
    expect(toggleRolePermissionKey([], "deals:write", offeredKeys)).toEqual([
      "pipeline:read",
      "deals:read",
      "deals:write",
    ]);
  });

  it("removes everything that depends on the board when the board is unticked", () => {
    expect(
      toggleRolePermissionKey(
        ["pipeline:read", "deals:read", "deals:write", "reports:read"],
        "pipeline:read",
        offeredKeys,
      ),
    ).toEqual(["reports:read"]);
  });
});

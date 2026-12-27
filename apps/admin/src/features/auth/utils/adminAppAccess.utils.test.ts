import { describe, expect, it } from "vitest";

import { canOpenAdminApp } from "./adminAppAccess.utils";

const WORKSPACE_PATH = "/admin/brand";
const shopper = { role: "CUSTOMER", hasPlatformAccess: false, hasCrmAccess: false } as const;

describe("canOpenAdminApp", () => {
  it.each(["ADMIN", "BRAND_OWNER", "TENANT_STAFF"] as const)("lets in the %s role", (role) => {
    expect(canOpenAdminApp({ ...shopper, role }, WORKSPACE_PATH)).toBe(true);
  });

  it("lets in a shopper account that works as brand staff", () => {
    expect(canOpenAdminApp({ ...shopper, hasCrmAccess: true }, WORKSPACE_PATH)).toBe(true);
  });

  it("keeps out a shopper who belongs to no workspace", () => {
    expect(canOpenAdminApp(shopper, WORKSPACE_PATH)).toBe(false);
  });

  it("lets a shopper open only the page that accepts their staff invite", () => {
    expect(canOpenAdminApp(shopper, "/admin/crm/invites/accept")).toBe(true);
    expect(canOpenAdminApp(shopper, "/admin/crm/invites")).toBe(false);
  });
});

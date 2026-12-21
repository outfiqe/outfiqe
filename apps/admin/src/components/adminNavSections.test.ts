import { describe, expect, it } from "vitest";

import type { AdminUser } from "@/features/auth/api/authSchemas";
import type { Organization } from "@/features/crm/api/crmSchemas";

import { buildAdminNavSections } from "./adminNavSections";

const organization = (overrides: Partial<Organization>): Organization => ({
  id: "org-1",
  name: "Meridian",
  plan: "trial",
  trialEndsAt: null,
  linkedBrandId: "brand-1",
  superAdminMembershipId: null,
  viewerIsSuperAdmin: false,
  viewerPermissionKeys: [],
  pendingOwnershipTransfer: null,
  advancedFeaturesEnabled: false,
  ...overrides,
});

const platformStaff: AdminUser = {
  id: "user-1",
  name: "Staff Member",
  email: "staff@outfiqe.test",
  avatarUrl: null,
  role: "ADMIN",
  hasPlatformAccess: true,
  isCoFounder: false,
  hiddenPlatformNavKeys: [],
  platformPermissionKeys: [],
  crmHomeSubdomain: null,
};

const brandItemLabels = (crmOrganization: Organization): string[] | undefined =>
  buildAdminNavSections(null, crmOrganization)
    .find(({ id }) => id === "brand")
    ?.items.map(({ label }) => label);

describe("buildAdminNavSections", () => {
  it("shows no sections for a viewer with no platform access and no CRM organization", () => {
    expect(buildAdminNavSections(null, undefined)).toEqual([]);
  });

  it("adds a Brand section with only the pages the member's role allows", () => {
    expect(
      brandItemLabels(organization({ viewerPermissionKeys: ["products:view", "orders:view"] })),
    ).toEqual(["Products", "Size standards", "Orders"]);
  });

  it("gives the workspace owner every Brand page", () => {
    expect(brandItemLabels(organization({ viewerIsSuperAdmin: true }))).toEqual([
      "Overview",
      "Products",
      "Discounts",
      "Size standards",
      "Orders",
      "Returns",
      "Pickup locations",
      "Tag reviews",
      "Outfit offers",
      "Earnings",
      "Staff",
      "Activity",
    ]);
  });

  it("keeps the Staff page for the workspace owner, whatever a staff role grants", () => {
    expect(
      brandItemLabels(
        organization({
          viewerPermissionKeys: ["orders:view", "members:read", "members:manage", "roles:manage"],
        }),
      ),
    ).toEqual(["Orders"]);
  });

  it("shows the returns and pickup location pages only to roles that hold their permission", () => {
    expect(
      brandItemLabels(
        organization({ viewerPermissionKeys: ["returns:handle", "pickup_locations:manage"] }),
      ),
    ).toEqual(["Returns", "Pickup locations"]);
    expect(brandItemLabels(organization({ viewerPermissionKeys: ["orders:view"] }))).toEqual([
      "Orders",
    ]);
  });

  it("shows tag reviews, outfit offers and earnings only to roles that hold their permission", () => {
    expect(
      brandItemLabels(
        organization({
          viewerPermissionKeys: ["tag_reviews:manage", "outfit_offers:manage", "earnings:view"],
        }),
      ),
    ).toEqual(["Tag reviews", "Outfit offers", "Earnings"]);
    expect(brandItemLabels(organization({ viewerPermissionKeys: ["earnings:view"] }))).toEqual([
      "Earnings",
    ]);
  });

  it("shows discounts to roles that manage prices and size standards to roles that view products", () => {
    expect(brandItemLabels(organization({ viewerPermissionKeys: ["prices:manage"] }))).toEqual([
      "Discounts",
    ]);
    expect(brandItemLabels(organization({ viewerPermissionKeys: ["products:view"] }))).toEqual([
      "Products",
      "Size standards",
    ]);
  });

  it("leaves the Brand section out when the role holds no brand permission", () => {
    expect(
      brandItemLabels(organization({ viewerPermissionKeys: ["contacts:read"] })),
    ).toBeUndefined();
  });

  it("leaves the Brand section out of a workspace that is not linked to a brand", () => {
    expect(
      brandItemLabels(organization({ linkedBrandId: null, viewerIsSuperAdmin: true })),
    ).toBeUndefined();
  });
  describe("CRM section in a brand workspace", () => {
    const sectionIds = (crmOrganization: Organization) =>
      buildAdminNavSections(null, crmOrganization).map(({ id }) => id);

    it("hides the CRM section from a member whose role holds no CRM permission", () => {
      expect(sectionIds(organization({ viewerPermissionKeys: ["products:view"] }))).toEqual([
        "brand",
      ]);
    });

    it("keeps the CRM section for a member whose role holds a CRM permission", () => {
      expect(
        sectionIds(
          organization({ viewerPermissionKeys: ["customers:read"], advancedFeaturesEnabled: true }),
        ),
      ).toEqual(["crm"]);
    });

    it("lists Brand before CRM for the workspace owner", () => {
      expect(
        sectionIds(organization({ viewerIsSuperAdmin: true, advancedFeaturesEnabled: true })),
      ).toEqual(["brand", "crm"]);
    });

    it("keeps the CRM section in an organization that is not a brand workspace", () => {
      expect(sectionIds(organization({ linkedBrandId: null }))).toEqual(["crm"]);
    });
  });
});

describe("CRM section when the CRM add-on is not active", () => {
  const crmItems = (crmOrganization: Organization, hasPlatformAccess = false) =>
    buildAdminNavSections(hasPlatformAccess ? platformStaff : null, crmOrganization).find(
      ({ id }) => id === "crm",
    )?.items;

  it("reduces the owner's CRM section to a single Pro upgrade item", () => {
    expect(crmItems(organization({ viewerIsSuperAdmin: true }))).toEqual([
      expect.objectContaining({ href: "/crm/upgrade", label: "CRM", badge: "Pro" }),
    ]);
  });

  it("shows staff no CRM item at all", () => {
    expect(crmItems(organization({ viewerPermissionKeys: ["customers:read"] }))).toBeUndefined();
  });

  it("shows the full CRM section once the add-on is active", () => {
    const items = crmItems(
      organization({ viewerIsSuperAdmin: true, advancedFeaturesEnabled: true }),
    );
    expect(items?.map(({ label }) => label)).toContain("Sales board");
    expect(items?.some(({ badge }) => badge !== undefined)).toBe(false);
  });

  it("keeps the full CRM section first for platform staff in a brand workspace", () => {
    const sections = buildAdminNavSections(
      platformStaff,
      organization({ viewerIsSuperAdmin: true }),
    );
    expect(sections.map(({ id }) => id)).toEqual(["crm", "brand", "platform"]);
    expect(sections[0]?.items.map(({ label }) => label)).toContain("Sales board");
  });

  it("keeps the old order and items in a workspace that is not linked to a brand", () => {
    const sections = buildAdminNavSections(
      null,
      organization({ linkedBrandId: null, viewerIsSuperAdmin: true }),
    );
    expect(sections.map(({ id }) => id)).toEqual(["crm"]);
    expect(sections[0]?.items.map(({ label }) => label)).toContain("Sales board");
  });
});

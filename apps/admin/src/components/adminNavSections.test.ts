import { describe, expect, it } from "vitest";

import type { AdminUser } from "@/features/auth/api/authSchemas";
import { OUTFIT_OFFERS_FEATURE_FLAG } from "@/features/brand-outfit-offers/constants/outfitOffersFeature.constants";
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

const workspaceLabels = (
  crmOrganization: Organization,
  enabledFeatureKeys: readonly string[] = [OUTFIT_OFFERS_FEATURE_FLAG],
): string[] | undefined =>
  buildAdminNavSections(null, crmOrganization, enabledFeatureKeys)
    .find(({ id }) => id === "workspace")
    ?.items.flatMap(({ label, items }) => (items ? items.map((child) => child.label) : [label]));

describe("buildAdminNavSections", () => {
  it("shows no sections for a viewer with no platform access and no CRM organization", () => {
    expect(buildAdminNavSections(null, undefined, [])).toEqual([]);
  });

  it("hides outfit offers from a brand workspace while the feature is switched off", () => {
    const crmOrganization = organization({ viewerIsSuperAdmin: true });

    expect(workspaceLabels(crmOrganization, [])).not.toContain("Outfit offers");
    expect(workspaceLabels(crmOrganization)).toContain("Outfit offers");
  });

  it("adds a Workspace section with only the pages the member's role allows", () => {
    expect(
      workspaceLabels(organization({ viewerPermissionKeys: ["products:view", "orders:view"] })),
    ).toEqual(["Orders", "Products", "Size standards"]);
  });

  it("gives the workspace owner every page, with the paid ones included", () => {
    expect(workspaceLabels(organization({ viewerIsSuperAdmin: true }))).toEqual([
      "Overview",
      "Orders",
      "Products",
      "Size standards",
      "Discounts",
      "Returns",
      "Pickup locations",
      "Tag reviews",
      "Outfit offers",
      "Partners",
      "Earnings",
      "Billing",
      "Staff",
      "Roles",
      "Activity",
      "Audit",
      "Customers",
      "Contacts",
      "Customer tickets",
      "Sales board",
      "Tasks",
      "Reports",
    ]);
  });

  it("keeps the Staff page for the workspace owner, whatever a staff role grants", () => {
    expect(
      workspaceLabels(
        organization({
          viewerPermissionKeys: ["orders:view", "members:read", "members:manage", "roles:manage"],
        }),
      ),
    ).toEqual(["Orders"]);
  });

  it("shows the returns and pickup location pages only to roles that hold their permission", () => {
    expect(
      workspaceLabels(
        organization({ viewerPermissionKeys: ["returns:handle", "pickup_locations:manage"] }),
      ),
    ).toEqual(["Returns", "Pickup locations"]);
    expect(workspaceLabels(organization({ viewerPermissionKeys: ["orders:view"] }))).toEqual([
      "Orders",
    ]);
  });

  it("shows tag reviews, outfit offers and earnings only to roles that hold their permission", () => {
    expect(
      workspaceLabels(
        organization({
          viewerPermissionKeys: ["tag_reviews:manage", "outfit_offers:manage", "earnings:view"],
        }),
      ),
    ).toEqual(["Tag reviews", "Outfit offers", "Earnings"]);
    expect(workspaceLabels(organization({ viewerPermissionKeys: ["earnings:view"] }))).toEqual([
      "Earnings",
    ]);
  });

  it("shows discounts to roles that manage prices and size standards to roles that view products", () => {
    expect(workspaceLabels(organization({ viewerPermissionKeys: ["prices:manage"] }))).toEqual([
      "Discounts",
    ]);
    expect(workspaceLabels(organization({ viewerPermissionKeys: ["products:view"] }))).toEqual([
      "Products",
      "Size standards",
    ]);
  });

  it("leaves the section out when the role holds no permission at all", () => {
    expect(
      workspaceLabels(organization({ viewerPermissionKeys: ["contacts:read"] })),
    ).toBeUndefined();
  });

  it("gives a workspace that is not linked to a brand no Workspace section", () => {
    expect(
      workspaceLabels(organization({ linkedBrandId: null, viewerIsSuperAdmin: true })),
    ).toBeUndefined();
  });
});

describe("sections outside a brand workspace member's view", () => {
  const sectionsFor = (user: AdminUser | null, crmOrganization: Organization) =>
    buildAdminNavSections(user, crmOrganization, [OUTFIT_OFFERS_FEATURE_FLAG]).map(
      ({ id, items }) => ({
        id,
        labels: items.map(({ label }) => label),
        isFlat: items.every((item) => !item.items),
      }),
    );

  it("keeps the CRM, Brand and Platform sections for platform staff in a brand workspace", () => {
    const [crm, brand, platform] = sectionsFor(
      platformStaff,
      organization({ viewerIsSuperAdmin: true }),
    );

    expect([crm?.id, brand?.id, platform?.id]).toEqual(["crm", "brand", "platform"]);
    expect(crm?.isFlat).toBe(true);
    expect(crm?.labels).toEqual([
      "Overview",
      "Partners",
      "Customers",
      "Contacts",
      "Sales board",
      "Tasks",
      "Customer tickets",
      "Reports",
      "Roles",
      "Audit",
      "Billing",
    ]);
    expect(brand?.labels.slice(0, 3)).toEqual(["Overview", "Products", "Discounts"]);
  });

  it("keeps the flat CRM section in a workspace that is not linked to a brand", () => {
    const sections = sectionsFor(
      null,
      organization({ linkedBrandId: null, viewerIsSuperAdmin: true }),
    );

    expect(sections.map(({ id }) => id)).toEqual(["crm"]);
    expect(sections[0]?.isFlat).toBe(true);
    expect(sections[0]?.labels).toContain("Sales board");
  });

  it("keeps only the Platform section in the platform organization", () => {
    const sections = sectionsFor(
      platformStaff,
      organization({ linkedBrandId: null, isPlatformOrg: true }),
    );

    expect(sections.map(({ id }) => id)).toEqual(["platform"]);
  });
});

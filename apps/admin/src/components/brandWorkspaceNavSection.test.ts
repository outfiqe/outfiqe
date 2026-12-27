import type { SidebarNavItem } from "@outfiqe/components";
import { describe, expect, it } from "vitest";

import { OUTFIT_OFFERS_FEATURE_FLAG } from "@/features/brand-outfit-offers/constants/outfitOffersFeature.constants";
import { BRAND_PERMISSION } from "@/features/brand-workspace/constants/brandPermission.constants";
import type { Organization } from "@/features/crm/api/crmSchemas";

import { BRAND_SUB_ITEMS, CRM_SUB_ITEMS } from "./adminSidebarNavItems";
import {
  BRAND_WORKSPACE_GROUPS,
  BRAND_WORKSPACE_UNGROUPED_ITEM_IDS,
  buildBrandWorkspaceSection,
  findBrandWorkspaceGroupNodeId,
} from "./brandWorkspaceNavSection";

const organization = (overrides: Partial<Organization> = {}): Organization => ({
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

const owner = (advancedFeaturesEnabled: boolean) =>
  organization({ viewerIsSuperAdmin: true, advancedFeaturesEnabled });

const EVERY_PERMISSION_KEY = [...BRAND_SUB_ITEMS, ...CRM_SUB_ITEMS].flatMap(
  ({ permissionKey }) => permissionKey ?? [],
);

const itemsOf = (crmOrganization: Organization): readonly SidebarNavItem[] =>
  buildBrandWorkspaceSection(crmOrganization, [OUTFIT_OFFERS_FEATURE_FLAG])?.items ?? [];

const outline = (items: readonly SidebarNavItem[]) =>
  items.map(({ label, items: children }) =>
    children ? [label, children.map((child) => child.label)] : label,
  );

const findItem = (items: readonly SidebarNavItem[], label: string): SidebarNavItem | undefined =>
  items.flatMap((item) => [item, ...(item.items ?? [])]).find((item) => item.label === label);

describe("buildBrandWorkspaceSection", () => {
  it("places every Brand and CRM item exactly once", () => {
    const placedIds = [
      ...BRAND_WORKSPACE_UNGROUPED_ITEM_IDS,
      ...BRAND_WORKSPACE_GROUPS.flatMap(({ itemIds }) => itemIds),
    ];

    expect([...placedIds].sort()).toEqual(
      [...BRAND_SUB_ITEMS, ...CRM_SUB_ITEMS].map(({ id }) => id).sort(),
    );
  });

  it("gives an owner with an active CRM every page, grouped and without locks", () => {
    const items = itemsOf(owner(true));

    expect(outline(items)).toEqual([
      "Overview",
      "Orders",
      ["Catalogue", ["Products", "Size standards", "Discounts"]],
      ["Fulfilment", ["Returns", "Pickup locations"]],
      ["Creators", ["Tag reviews", "Outfit offers", "Partners"]],
      ["Finance", ["Earnings", "Billing"]],
      ["Team", ["Staff", "Roles", "Activity", "Audit"]],
      ["Customers", ["Customers", "Contacts", "Customer tickets"]],
      ["Sales", ["CRM overview", "Sales board", "Tasks", "Reports"]],
    ]);
    const everyItem = items.flatMap((item) => [item, ...(item.items ?? [])]);
    expect(everyItem.some(({ isLocked, badge }) => isLocked || badge)).toBe(false);
  });

  it("keeps the same group order for an owner whose CRM is locked", () => {
    const groupLabels = (crmOrganization: Organization) =>
      itemsOf(crmOrganization).map(({ label }) => label);

    expect(groupLabels(owner(false))).toEqual(groupLabels(owner(true)));
    expect(outline(itemsOf(owner(false))).at(-1)).toEqual([
      "Sales",
      ["Sales board", "Tasks", "Reports"],
    ]);
  });

  it("badges a fully locked group once and marks its items as locked without badges", () => {
    for (const label of ["Customers", "Sales"]) {
      const group = itemsOf(owner(false)).find((item) => item.label === label);

      expect(group).toMatchObject({ badge: "Pro", isLocked: true });
      expect(group?.items?.every(({ isLocked, badge }) => isLocked && !badge)).toBe(true);
    }
  });

  it("badges only the locked item of a mixed group", () => {
    const creators = itemsOf(owner(false)).find(({ label }) => label === "Creators");

    expect(creators?.badge).toBeUndefined();
    expect(creators?.isLocked).toBeUndefined();
    expect(findItem(itemsOf(owner(false)), "Partners")).toMatchObject({
      badge: "Pro",
      isLocked: true,
      href: "/crm/partners",
    });
    expect(findItem(itemsOf(owner(false)), "Tag reviews")?.isLocked).toBeUndefined();
  });

  it("leaves the free pages unlocked for an owner without the CRM", () => {
    for (const label of ["Roles", "Audit", "Billing"]) {
      expect(findItem(itemsOf(owner(false)), label)?.isLocked).toBeUndefined();
    }
  });

  it("hides paid pages from staff while the CRM is locked", () => {
    const staff = organization({ viewerPermissionKeys: EVERY_PERMISSION_KEY });

    expect(outline(itemsOf(staff))).toEqual([
      "Overview",
      "Orders",
      ["Catalogue", ["Products", "Size standards", "Discounts"]],
      ["Fulfilment", ["Returns", "Pickup locations"]],
      ["Creators", ["Tag reviews", "Outfit offers"]],
      ["Finance", ["Earnings", "Billing"]],
      ["Team", ["Roles", "Activity", "Audit"]],
    ]);
  });

  it("shows staff the paid pages their role allows once the CRM is active", () => {
    const staff = organization({
      advancedFeaturesEnabled: true,
      viewerPermissionKeys: ["customers:read", "contacts:read"],
    });

    expect(outline(itemsOf(staff))).toEqual([
      ["Customers", ["Customers", "Contacts"]],
      "CRM overview",
    ]);
  });

  it("shows a group with one visible page as that plain page", () => {
    const items = itemsOf(
      organization({ viewerPermissionKeys: [BRAND_PERMISSION.RETURNS_HANDLE, "roles:read"] }),
    );

    expect(outline(items)).toEqual(["Returns", "Roles"]);
    expect(items.every(({ items: children }) => !children)).toBe(true);
  });

  it("keeps the CRM overview from staff whose role holds no CRM permission", () => {
    const staff = organization({
      advancedFeaturesEnabled: true,
      viewerPermissionKeys: [BRAND_PERMISSION.ORDERS_VIEW],
    });

    expect(outline(itemsOf(staff))).toEqual(["Orders"]);
  });

  it("returns no section when the role allows nothing", () => {
    expect(buildBrandWorkspaceSection(organization(), [])).toBeNull();
  });

  it("names the group that holds a page", () => {
    expect(findBrandWorkspaceGroupNodeId("crm-partners")).toBe("brand-workspace-group-creators");
    expect(findBrandWorkspaceGroupNodeId("brand-overview")).toBeUndefined();
  });
});

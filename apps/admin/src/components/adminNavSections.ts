import type { SidebarNavItem, SidebarNavSection } from "@outfiqe/components";

import type { AdminUser } from "@/features/auth/api/authSchemas";
import type { Organization } from "@/features/crm/api/crmSchemas";
import { canOpenPlatformOverview } from "@/lib/platformPermissions";

import {
  groupPlatformNavItems,
  isBrandWorkspaceMember,
  isCrmSubItemVisible,
  isFeatureOnForItem,
  shouldShowCrmSection,
  shouldShowCrmSectionToMember,
  shouldShowPlatformSection,
} from "./AdminSidebar.utils";
import {
  BRAND_SUB_ITEMS,
  CRM_SUB_ITEMS,
  PLATFORM_NAV_GROUP_ICONS,
  PLATFORM_NAV_ITEMS,
  PLATFORM_OVERVIEW_NAV_ITEM,
  toNavItem,
} from "./adminSidebarNavItems";
import { buildBrandWorkspaceSection } from "./brandWorkspaceNavSection";

const listPlatformNavItems = (user: AdminUser | null): SidebarNavItem[] => [
  ...(user && canOpenPlatformOverview(user) ? [PLATFORM_OVERVIEW_NAV_ITEM] : []),
  ...groupPlatformNavItems(
    PLATFORM_NAV_ITEMS,
    { isCoFounder: user?.isCoFounder ?? false, hiddenNavKeys: user?.hiddenPlatformNavKeys ?? [] },
    PLATFORM_NAV_GROUP_ICONS,
  ),
];

const buildCrmSection = (
  user: AdminUser | null,
  crmOrganization: Organization | undefined,
): SidebarNavSection | null => {
  if (!shouldShowCrmSection(crmOrganization)) return null;

  const visibleCrmSubItems = CRM_SUB_ITEMS.filter((crmItem) =>
    isCrmSubItemVisible(crmItem, crmOrganization),
  );
  const canSeeCrmSection =
    user?.hasPlatformAccess === true ||
    shouldShowCrmSectionToMember(crmOrganization, visibleCrmSubItems);

  return canSeeCrmSection
    ? { id: "crm", label: "CRM", items: visibleCrmSubItems.map(toNavItem) }
    : null;
};

const buildBrandSection = (
  crmOrganization: Organization | undefined,
  enabledFeatureKeys: readonly string[],
): SidebarNavSection | null => {
  if (!shouldShowCrmSection(crmOrganization)) return null;

  const visibleBrandItems = BRAND_SUB_ITEMS.filter(
    (brandItem) =>
      isFeatureOnForItem(brandItem, enabledFeatureKeys) &&
      isCrmSubItemVisible(brandItem, crmOrganization),
  ).map(toNavItem);

  return visibleBrandItems.length > 0
    ? { id: "brand", label: "Brand", items: visibleBrandItems }
    : null;
};

export const buildAdminNavSections = (
  user: AdminUser | null,
  crmOrganization: Organization | undefined,
  enabledFeatureKeys: readonly string[],
): SidebarNavSection[] => {
  const hasPlatformAccess = user?.hasPlatformAccess ?? false;

  if (
    crmOrganization &&
    shouldShowCrmSection(crmOrganization) &&
    isBrandWorkspaceMember(crmOrganization, hasPlatformAccess)
  ) {
    const workspaceSection = buildBrandWorkspaceSection(crmOrganization, enabledFeatureKeys);
    return workspaceSection ? [workspaceSection] : [];
  }

  const crmSection = buildCrmSection(user, crmOrganization);
  const brandSection = buildBrandSection(crmOrganization, enabledFeatureKeys);

  return [
    ...[crmSection, brandSection].filter((section) => section !== null),
    ...(shouldShowPlatformSection(hasPlatformAccess, crmOrganization)
      ? [{ id: "platform", label: "Platform", items: listPlatformNavItems(user) }]
      : []),
  ];
};

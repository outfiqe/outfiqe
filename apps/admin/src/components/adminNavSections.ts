import type { SidebarNavItem, SidebarNavSection } from "@outfiqe/components";

import type { AdminUser } from "@/features/auth/api/authSchemas";
import type { Organization } from "@/features/crm/api/crmSchemas";
import { canOpenPlatformOverview } from "@/lib/platformPermissions";

import {
  groupPlatformNavItems,
  isCrmSubItemVisible,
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

const listPlatformNavItems = (user: AdminUser | null): SidebarNavItem[] => [
  ...(user && canOpenPlatformOverview(user) ? [PLATFORM_OVERVIEW_NAV_ITEM] : []),
  ...groupPlatformNavItems(
    PLATFORM_NAV_ITEMS,
    { isCoFounder: user?.isCoFounder ?? false, hiddenNavKeys: user?.hiddenPlatformNavKeys ?? [] },
    PLATFORM_NAV_GROUP_ICONS,
  ),
];

export const buildAdminNavSections = (
  user: AdminUser | null,
  crmOrganization: Organization | undefined,
): SidebarNavSection[] => {
  const visibleCrmSubItems = CRM_SUB_ITEMS.filter((crmItem) =>
    isCrmSubItemVisible(crmItem, crmOrganization),
  );
  const visibleCrmItems = visibleCrmSubItems.map(toNavItem);
  const canSeeCrmSection =
    user?.hasPlatformAccess === true ||
    shouldShowCrmSectionToMember(crmOrganization, visibleCrmSubItems);

  const visibleBrandItems = BRAND_SUB_ITEMS.filter((brandItem) =>
    isCrmSubItemVisible(brandItem, crmOrganization),
  ).map(toNavItem);

  return [
    ...(shouldShowCrmSection(crmOrganization) && canSeeCrmSection
      ? [{ id: "crm", label: "CRM", items: visibleCrmItems }]
      : []),
    ...(shouldShowCrmSection(crmOrganization) && visibleBrandItems.length > 0
      ? [{ id: "brand", label: "Brand", items: visibleBrandItems }]
      : []),
    ...(shouldShowPlatformSection(user?.hasPlatformAccess ?? false, crmOrganization)
      ? [{ id: "platform", label: "Platform", items: listPlatformNavItems(user) }]
      : []),
  ];
};

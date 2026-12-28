import type { SidebarIcon, SidebarNavItem } from "@outfiqe/components";
import type { PlatformNavKey } from "@outfiqe/utils";

import { isPathWithin } from "@/lib/isPathWithin";

type CrmItemVisibilityRules = {
  permissionKey: string | null;
  requiresLinkedBrand?: boolean;
  requiresWorkspaceOwner?: boolean;
};

export const isAdminNavReady = (
  isAuthResolved: boolean,
  hasCrmOrganizationAnswered: boolean,
): boolean => isAuthResolved && hasCrmOrganizationAnswered;

export const shouldRefetchCrmOrganizationOnFocus = (query: {
  state: { status: "pending" | "error" | "success" };
}): boolean => query.state.status !== "error";

export const PLATFORM_NAV_GROUP_ORDER = [
  "brand-tenants",
  "catalog",
  "commerce",
  "moderation",
  "finance",
  "growth",
  "platform-settings",
] as const;

export type PlatformNavGroupKey = (typeof PLATFORM_NAV_GROUP_ORDER)[number];

export const PLATFORM_NAV_GROUP_LABELS: Record<PlatformNavGroupKey, string> = {
  "brand-tenants": "Brand & Tenants",
  catalog: "Catalog",
  commerce: "Commerce",
  moderation: "Moderation & Support",
  finance: "Finance",
  growth: "Growth",
  "platform-settings": "Platform Settings",
};

export type PlatformNavItem = Omit<SidebarNavItem, "id"> & {
  id: PlatformNavKey;
  group: PlatformNavGroupKey;
  coFounderOnly?: boolean;
};

type PlatformNavViewer = {
  isCoFounder: boolean;
  hiddenNavKeys: string[];
};

export const isPlatformNavItemVisible = (
  navItem: PlatformNavItem,
  viewer: PlatformNavViewer,
): boolean => {
  const { isCoFounder, hiddenNavKeys } = viewer;
  const isReservedForCoFounders = navItem.coFounderOnly && !isCoFounder;
  return !isReservedForCoFounders && (isCoFounder || !hiddenNavKeys.includes(navItem.id));
};

export const findPlatformNavItemForPath = (
  navItems: readonly PlatformNavItem[],
  pathname: string,
): PlatformNavItem | undefined =>
  navItems
    .filter((navItem) => isPathWithin(pathname, navItem.href))
    .sort((longer, shorter) => shorter.href.length - longer.href.length)[0];

export const findFirstVisiblePlatformHref = (
  navItems: readonly PlatformNavItem[],
  viewer: PlatformNavViewer,
): string | undefined => {
  for (const groupKey of PLATFORM_NAV_GROUP_ORDER) {
    const firstVisibleItem = navItems.find(
      (navItem) => navItem.group === groupKey && isPlatformNavItemVisible(navItem, viewer),
    );
    if (firstVisibleItem) return firstVisibleItem.href;
  }
  return undefined;
};

const toSidebarNavItem = ({
  coFounderOnly: _coFounderOnly,
  group: _group,
  ...navItem
}: PlatformNavItem): SidebarNavItem => navItem;

export const groupPlatformNavItems = (
  navItems: readonly PlatformNavItem[],
  viewer: PlatformNavViewer,
  groupIcons: Readonly<Record<PlatformNavGroupKey, SidebarIcon>>,
): SidebarNavItem[] => {
  const visibleItems = navItems.filter((navItem) => isPlatformNavItemVisible(navItem, viewer));

  return PLATFORM_NAV_GROUP_ORDER.reduce<SidebarNavItem[]>((groups, groupKey) => {
    const groupItems = visibleItems
      .filter((navItem) => navItem.group === groupKey)
      .map(toSidebarNavItem);
    const [firstGroupItem] = groupItems;

    if (!firstGroupItem) return groups;

    groups.push({
      id: `platform-group-${groupKey}`,
      label: PLATFORM_NAV_GROUP_LABELS[groupKey],
      href: firstGroupItem.href,
      icon: groupIcons[groupKey],
      items: groupItems,
    });
    return groups;
  }, []);
};

type CrmOrganizationContext = {
  viewerIsSuperAdmin: boolean;
  viewerPermissionKeys: string[];
  linkedBrandId: string | null;
};

export const shouldShowCrmSection = (
  crmOrganization: { isPlatformOrg?: boolean } | undefined,
): boolean => crmOrganization !== undefined && crmOrganization.isPlatformOrg !== true;

export const shouldShowCrmSectionToMember = (
  crmOrganization: CrmOrganizationContext | undefined,
  visibleCrmItems: readonly { permissionKey: string | null }[],
): boolean => {
  if (!crmOrganization || crmOrganization.linkedBrandId === null) return true;
  if (crmOrganization.viewerIsSuperAdmin) return true;
  return visibleCrmItems.some(({ permissionKey }) => permissionKey !== null);
};

export const shouldShowPlatformSection = (
  hasPlatformAccess: boolean,
  crmOrganization: { isPlatformOrg?: boolean } | undefined,
): boolean => hasPlatformAccess && crmOrganization?.isPlatformOrg !== false;

const PLATFORM_AREA_LABEL = "Admin";
const WORKSPACE_AREA_LABEL = "Workspace";

export const resolveShellAreaLabel = (viewer: {
  hasPlatformAccess: boolean;
  isOnTenantHost: boolean;
  brandName?: string | null;
}): string => {
  if (!viewer.isOnTenantHost || viewer.hasPlatformAccess) return PLATFORM_AREA_LABEL;
  return viewer.brandName ?? WORKSPACE_AREA_LABEL;
};

export const resolveWorkspaceBrandName = (
  crmOrganization: { name: string; linkedBrandId: string | null } | undefined,
): string | null =>
  crmOrganization && crmOrganization.linkedBrandId !== null ? crmOrganization.name : null;

const PLATFORM_STAFF_ACCOUNT_LABEL = "Admin account";
const BRAND_OWNER_ACCOUNT_LABEL = "Owner";

export const resolveAccountLabel = (viewer: {
  hasPlatformAccess: boolean;
  crmRoleName: string | undefined;
  isBrandWorkspaceOwner?: boolean;
}): string => {
  if (viewer.hasPlatformAccess) return PLATFORM_STAFF_ACCOUNT_LABEL;
  if (viewer.isBrandWorkspaceOwner) return BRAND_OWNER_ACCOUNT_LABEL;
  return viewer.crmRoleName ?? PLATFORM_STAFF_ACCOUNT_LABEL;
};

export const isBrandWorkspaceOwner = (
  crmOrganization: Pick<CrmOrganizationContext, "viewerIsSuperAdmin" | "linkedBrandId"> | undefined,
): boolean =>
  crmOrganization !== undefined &&
  crmOrganization.linkedBrandId !== null &&
  crmOrganization.viewerIsSuperAdmin;

type CrmAvailabilityContext = {
  linkedBrandId: string | null;
  isPlatformOrg?: boolean;
  advancedFeaturesEnabled: boolean;
};

export const isBrandCrmLocked = (
  crmOrganization: CrmAvailabilityContext | undefined,
  hasPlatformAccess: boolean,
): boolean =>
  !hasPlatformAccess &&
  crmOrganization !== undefined &&
  crmOrganization.linkedBrandId !== null &&
  crmOrganization.isPlatformOrg !== true &&
  !crmOrganization.advancedFeaturesEnabled;

export const isBrandWorkspaceMember = (
  crmOrganization: { linkedBrandId: string | null } | undefined,
  hasPlatformAccess: boolean,
): boolean =>
  !hasPlatformAccess && crmOrganization !== undefined && crmOrganization.linkedBrandId !== null;

export const isFeatureOnForItem = (
  { featureFlag }: { featureFlag?: string },
  enabledFeatureKeys: readonly string[],
): boolean => featureFlag === undefined || enabledFeatureKeys.includes(featureFlag);

const CRM_ITEM_HIDDEN = false;
const CRM_ITEM_VISIBLE = true;

export const isCrmSubItemVisible = (
  crmItem: CrmItemVisibilityRules,
  crmOrganization: CrmOrganizationContext | undefined,
): boolean => {
  if (!crmOrganization) return CRM_ITEM_HIDDEN;
  if (crmItem.requiresLinkedBrand && crmOrganization.linkedBrandId === null) {
    return CRM_ITEM_HIDDEN;
  }
  if (crmItem.requiresWorkspaceOwner && !crmOrganization.viewerIsSuperAdmin) {
    return CRM_ITEM_HIDDEN;
  }
  if (crmItem.permissionKey === null) return CRM_ITEM_VISIBLE;
  return (
    crmOrganization.viewerIsSuperAdmin ||
    crmOrganization.viewerPermissionKeys.includes(crmItem.permissionKey)
  );
};

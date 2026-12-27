import type { AdminUser } from "@/features/auth/api/authSchemas";
import type { Organization } from "@/features/crm/api/crmSchemas";
import { toCrmUpgradeHref } from "@/features/crm/upgrade/utils/crmFeature.utils";
import { isPathWithin } from "@/lib/isPathWithin";
import { canOpenPlatformOverview, PLATFORM_OVERVIEW_PATH } from "@/lib/platformPermissions";

import {
  findFirstVisiblePlatformHref,
  findPlatformNavItemForPath,
  isBrandCrmLocked,
  isCrmSubItemVisible,
  isPlatformNavItemVisible,
} from "./AdminSidebar.utils";
import { BRAND_SUB_ITEMS, CRM_UPGRADE_PATH, PLATFORM_NAV_ITEMS } from "./adminSidebarNavItems";

const CRM_HOME_PATH = "/crm";
const CRM_PATH_PREFIX = "/crm";
const CRM_PATHS_OPEN_WHILE_LOCKED = [
  "/crm/billing",
  "/crm/roles",
  "/crm/audit",
  "/crm/invites/accept",
  CRM_UPGRADE_PATH,
];

export type AdminLanding =
  { kind: "route"; href: string } | { kind: "tenant"; subdomain: string } | { kind: "no-sections" };

export type PlatformPathAccess = "not-platform" | "allowed" | "denied";

const toNavViewer = (user: AdminUser) => ({
  isCoFounder: user.isCoFounder,
  hiddenNavKeys: user.hiddenPlatformNavKeys,
});

const resolveTenantHomePath = (crmOrganization: Organization | undefined): string => {
  if (!crmOrganization || crmOrganization.linkedBrandId === null) return CRM_HOME_PATH;
  const firstBrandItem = BRAND_SUB_ITEMS.find((brandItem) =>
    isCrmSubItemVisible(brandItem, crmOrganization),
  );
  return firstBrandItem?.href ?? CRM_HOME_PATH;
};

export const resolveAdminLanding = (
  user: AdminUser,
  isOnTenantHost: boolean,
  crmOrganization?: Organization,
): AdminLanding => {
  if (isOnTenantHost) return { kind: "route", href: resolveTenantHomePath(crmOrganization) };

  if (user.hasPlatformAccess) {
    if (canOpenPlatformOverview(user)) return { kind: "route", href: PLATFORM_OVERVIEW_PATH };
    const firstSectionHref = findFirstVisiblePlatformHref(PLATFORM_NAV_ITEMS, toNavViewer(user));
    return firstSectionHref ? { kind: "route", href: firstSectionHref } : { kind: "no-sections" };
  }

  if (user.crmHomeSubdomain) return { kind: "tenant", subdomain: user.crmHomeSubdomain };
  return { kind: "route", href: CRM_HOME_PATH };
};

export const resolvePlatformPathAccess = (
  user: AdminUser,
  pathname: string,
): PlatformPathAccess => {
  if (pathname === PLATFORM_OVERVIEW_PATH) {
    return canOpenPlatformOverview(user) ? "allowed" : "denied";
  }

  const navItem = findPlatformNavItemForPath(PLATFORM_NAV_ITEMS, pathname);
  if (!navItem) return "not-platform";

  const isAllowed = user.hasPlatformAccess && isPlatformNavItemVisible(navItem, toNavViewer(user));
  return isAllowed ? "allowed" : "denied";
};

const isCrmPath = (pathname: string): boolean => isPathWithin(pathname, CRM_PATH_PREFIX);

const isCrmPathOpenWhileLocked = (pathname: string): boolean =>
  CRM_PATHS_OPEN_WHILE_LOCKED.some((openPath) => isPathWithin(pathname, openPath));

export const resolveCrmLockRedirect = (
  user: AdminUser,
  pathname: string,
  crmOrganization: Organization | undefined,
): string | null => {
  if (!crmOrganization || !isCrmPath(pathname)) return null;

  const isLocked = isBrandCrmLocked(crmOrganization, user.hasPlatformAccess);
  const isUpgradePath = isPathWithin(pathname, CRM_UPGRADE_PATH);
  if (!isLocked) return isUpgradePath ? CRM_HOME_PATH : null;

  if (crmOrganization.viewerIsSuperAdmin) {
    return isCrmPathOpenWhileLocked(pathname) ? null : toCrmUpgradeHref(pathname);
  }

  if (isCrmPathOpenWhileLocked(pathname) && !isUpgradePath) return null;
  const brandHomePath = resolveTenantHomePath(crmOrganization);
  return isCrmPath(brandHomePath) ? null : brandHomePath;
};

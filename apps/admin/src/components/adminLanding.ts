import type { AdminUser } from "@/features/auth/api/authSchemas";
import type { Organization } from "@/features/crm/api/crmSchemas";
import { canOpenPlatformOverview, PLATFORM_OVERVIEW_PATH } from "@/lib/platformPermissions";

import {
  findFirstVisiblePlatformHref,
  findPlatformNavItemForPath,
  isCrmSubItemVisible,
  isPlatformNavItemVisible,
} from "./AdminSidebar.utils";
import { BRAND_SUB_ITEMS, PLATFORM_NAV_ITEMS } from "./adminSidebarNavItems";

const CRM_HOME_PATH = "/crm";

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

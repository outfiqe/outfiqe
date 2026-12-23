import { HeaderBar } from "@outfiqe/components";
import { ThemeToggle, useMediaQuery } from "@outfiqe/design-system";
import { useRouterState } from "@tanstack/react-router";
import type { ReactNode } from "react";

import { useAuth } from "@/features/auth/components/AuthContext";
import { CrmSearchBox } from "@/features/crm/components/CrmSearchBox";
import { ImpersonationActivityBanner } from "@/features/crm/components/ImpersonationActivityBanner";
import { useCrmOrganizationQuery } from "@/features/crm/hooks/useCrmOrganizationQuery";
import { AdminNotificationBell } from "@/features/notifications";
import { CRM_SEARCH_TOUR_ANCHOR } from "@/features/product-tour";
import { WorkspaceSwitcher } from "@/features/workspace-switcher/components/WorkspaceSwitcher";
import { useHideBootLoader } from "@/lib/bootLoader";
import { isOnTenantHost } from "@/lib/tenantHost";

import { AccountMenu } from "./AccountMenu";
import { AdminNavMenu } from "./AdminNavMenu";
import { AdminSidebar } from "./AdminSidebar";
import {
  isBrandCrmLocked,
  resolveShellAreaLabel,
  resolveWorkspaceBrandName,
} from "./AdminSidebar.utils";
import { CRM_UPGRADE_PATH } from "./adminSidebarNavItems";
import { Logo } from "./Logo";

const BELOW_DESKTOP_MEDIA_QUERY = "(max-width: 1023.98px)";
const CRM_PATHS_WITHOUT_CRM_CHROME = ["/crm/invites/accept", CRM_UPGRADE_PATH];

const isCrmAreaPath = (pathname: string) =>
  pathname.startsWith("/crm") &&
  !CRM_PATHS_WITHOUT_CRM_CHROME.some((excludedPath) => pathname.startsWith(excludedPath));

export const AppShell = ({ children }: { children: ReactNode }) => {
  useHideBootLoader();
  const pathname = useRouterState({ select: (routerState) => routerState.location.pathname });
  const inCrmArea = isCrmAreaPath(pathname);
  const { state } = useAuth();
  const onTenantHost = isOnTenantHost();
  const isBelowDesktop = useMediaQuery(BELOW_DESKTOP_MEDIA_QUERY);
  const { data: crmOrganization } = useCrmOrganizationQuery({ enabled: onTenantHost });
  const hasPlatformAccess = state.status === "signed-in" && state.user.hasPlatformAccess;
  const showsCrmSearch = inCrmArea && !isBrandCrmLocked(crmOrganization, hasPlatformAccess);
  const areaLabel = resolveShellAreaLabel({
    hasPlatformAccess,
    isOnTenantHost: onTenantHost,
    brandName: resolveWorkspaceBrandName(crmOrganization),
  });

  return (
    <div className="min-h-dvh">
      <HeaderBar className="max-lg:flex-wrap max-lg:gap-y-2 sm:max-lg:gap-x-3 max-sm:gap-x-2 max-sm:px-3 max-sm:py-3">
        {isBelowDesktop && <AdminNavMenu />}
        <Logo className="shrink-0" hideWordmarkOnPhones />
        <span className="hidden self-center text-xs font-semibold uppercase tracking-widest text-muted-foreground max-lg:max-w-40 max-lg:truncate sm:inline">
          {areaLabel}
        </span>

        {showsCrmSearch && (
          <div
            data-tour-anchor={CRM_SEARCH_TOUR_ANCHOR}
            className="ml-auto flex min-w-0 flex-1 items-center justify-end gap-3 max-lg:order-last max-lg:ml-0 max-lg:basis-full max-lg:justify-center sm:ml-0 sm:justify-center max-lg:[&:not(:has(input))]:hidden"
          >
            <span className="hidden font-display text-lg font-bold tracking-tight sm:inline">
              <span className="text-primary">C</span>
              <span className="text-secondary">RM</span>
            </span>
            <CrmSearchBox />
          </div>
        )}

        <div
          className={`flex items-center gap-3 max-sm:gap-1.5 ${showsCrmSearch ? "max-lg:ml-auto" : "ml-auto"}`}
        >
          <WorkspaceSwitcher />
          <AdminNotificationBell />
          <ThemeToggle />
          <AccountMenu />
        </div>
      </HeaderBar>

      <div className="mx-auto flex max-w-[1440px] gap-4 px-4 pb-8 pt-4 sm:gap-6 sm:pb-10 sm:pt-5 lg:gap-8 lg:px-8">
        {!isBelowDesktop && <AdminSidebar />}
        <main className="min-w-0 flex-1">
          {inCrmArea && <ImpersonationActivityBanner />}
          {children}
        </main>
      </div>
    </div>
  );
};

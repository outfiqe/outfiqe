import { Navigate, useRouterState } from "@tanstack/react-router";
import type { ReactNode } from "react";

import { useAuth } from "@/features/auth/components/AuthContext";
import { useCrmOrganizationQuery } from "@/features/crm/hooks/useCrmOrganizationQuery";

import { resolveCrmLockRedirect } from "./adminLanding";
import { PagePendingSkeleton } from "./PagePendingSkeleton";

const CRM_PATH_PREFIX = "/crm";

export const CrmLockGuard = ({ children }: { children: ReactNode }) => {
  const { state } = useAuth();
  const pathname = useRouterState({ select: (routerState) => routerState.location.pathname });
  const isCrmPath = pathname === CRM_PATH_PREFIX || pathname.startsWith(`${CRM_PATH_PREFIX}/`);
  const { data: crmOrganization, isPending } = useCrmOrganizationQuery({
    enabled: isCrmPath && state.status === "signed-in",
  });

  if (!isCrmPath || state.status !== "signed-in") return <>{children}</>;
  if (isPending) return <PagePendingSkeleton />;

  const redirectHref = resolveCrmLockRedirect(state.user, pathname, crmOrganization);
  return redirectHref ? <Navigate href={redirectHref} replace /> : <>{children}</>;
};

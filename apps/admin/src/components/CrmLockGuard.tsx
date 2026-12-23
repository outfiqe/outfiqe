import { useNavigate, useRouterState } from "@tanstack/react-router";
import { type ReactNode, useEffect } from "react";

import { useAuth } from "@/features/auth/components/AuthContext";
import { useCrmOrganizationQuery } from "@/features/crm/hooks/useCrmOrganizationQuery";
import { isPathWithin } from "@/lib/isPathWithin";

import { resolveCrmLockRedirect } from "./adminLanding";
import { PagePendingSkeleton } from "./PagePendingSkeleton";

const CRM_PATH_PREFIX = "/crm";

export const CrmLockGuard = ({ children }: { children: ReactNode }) => {
  const { state } = useAuth();
  const navigate = useNavigate();
  const pathname = useRouterState({ select: (routerState) => routerState.location.pathname });
  const renderedPathname = useRouterState({
    select: (routerState) => routerState.matches.at(-1)?.pathname ?? routerState.location.pathname,
  });
  const isCrmPath = [pathname, renderedPathname].some((path) =>
    isPathWithin(path, CRM_PATH_PREFIX),
  );
  const { data: crmOrganization, isPending } = useCrmOrganizationQuery({
    enabled: isCrmPath && state.status === "signed-in",
  });

  const resolveRedirectFor = (path: string) =>
    state.status === "signed-in" && !isPending
      ? resolveCrmLockRedirect(state.user, path, crmOrganization)
      : null;
  const redirectHref = resolveRedirectFor(pathname);
  const isLockedPageStillRendered = resolveRedirectFor(renderedPathname) !== null;

  useEffect(() => {
    if (redirectHref) void navigate({ href: redirectHref, replace: true });
  }, [redirectHref, navigate]);

  if (!isCrmPath || state.status !== "signed-in") return <>{children}</>;
  if (isPending || redirectHref || isLockedPageStillRendered) return <PagePendingSkeleton />;
  return <>{children}</>;
};

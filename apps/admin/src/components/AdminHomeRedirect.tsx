import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";

import { useAuth } from "@/features/auth/components/AuthContext";
import { crmApi } from "@/features/crm/api/crmApi";
import { CRM_ORGANIZATION_STALE_TIME_MS } from "@/features/crm/constants/crmOrganizationQuery";
import { buildTenantWorkspaceUrl, isOnTenantHost } from "@/lib/tenantHost";

import { resolveAdminLanding } from "./adminLanding";
import { NoSectionAccess } from "./NoSectionAccess";

export const AdminHomeRedirect = () => {
  const { state } = useAuth();
  const navigate = useNavigate();
  const onTenantHost = isOnTenantHost();
  const { data: crmOrganization, isLoading: isCrmOrganizationLoading } = useQuery({
    queryKey: ["crm-organization"],
    queryFn: crmApi.getOrganization,
    retry: false,
    staleTime: CRM_ORGANIZATION_STALE_TIME_MS,
    enabled: onTenantHost && state.status === "signed-in",
  });
  const isWaitingForOrganization = onTenantHost && isCrmOrganizationLoading;
  const landing =
    state.status === "signed-in" && !isWaitingForOrganization
      ? resolveAdminLanding(state.user, onTenantHost, crmOrganization)
      : null;
  const tenantSubdomain = landing?.kind === "tenant" ? landing.subdomain : null;
  const inAppHref = landing?.kind === "route" ? landing.href : null;

  useEffect(() => {
    if (inAppHref) void navigate({ href: inAppHref, replace: true });
  }, [inAppHref, navigate]);

  useEffect(() => {
    if (!tenantSubdomain) return;
    window.location.replace(buildTenantWorkspaceUrl(tenantSubdomain));
  }, [tenantSubdomain]);

  if (!landing) return null;
  if (landing.kind === "route") return null;
  if (landing.kind === "no-sections") return <NoSectionAccess homeHref={null} />;

  return (
    <p role="status" className="text-sm text-muted-foreground">
      Taking you to your organization…
    </p>
  );
};

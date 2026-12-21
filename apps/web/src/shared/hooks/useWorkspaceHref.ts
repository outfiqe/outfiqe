"use client";

import { useAuth } from "@/features/auth";
import { ADMIN_URL } from "@/features/auth/utils/getDefaultRoute";
import { useTenantHost } from "@/shared/hooks/useTenantHost";
import { buildWorkspaceHomeUrl } from "@/shared/lib/workspaceUrl";

export const useWorkspaceHref = (): string | null => {
  const { state, hasCrmAccess, isStaff } = useAuth();
  const isOnTenantHost = useTenantHost();

  if (!hasCrmAccess || isStaff) return null;
  if (isOnTenantHost) return ADMIN_URL;

  const homeSubdomain = state.user?.crmHomeSubdomain;
  if (!homeSubdomain || typeof window === "undefined") return null;
  return buildWorkspaceHomeUrl(homeSubdomain);
};

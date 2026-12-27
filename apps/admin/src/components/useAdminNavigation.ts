import { useAuth } from "@/features/auth/components/AuthContext";
import { useCrmOrganizationQuery } from "@/features/crm/hooks/useCrmOrganizationQuery";
import { useFeatureFlags } from "@/lib/useFeatureFlags";

import { buildAdminNavSections } from "./adminNavSections";
import { isAdminNavReady, isBrandWorkspaceOwner, resolveAccountLabel } from "./AdminSidebar.utils";

export const ADMIN_NAV_ARIA_LABEL = "Admin";
export const ADMIN_NAV_SKELETON_ROW_COUNT = 8;

export const useAdminNavigation = () => {
  const { state } = useAuth();
  const { data: crmOrganization, isFetched: hasCrmOrganizationAnswered } =
    useCrmOrganizationQuery();
  const { enabledKeys } = useFeatureFlags();
  const user = state.status === "signed-in" ? state.user : null;

  return {
    isReady: isAdminNavReady(state.status !== "loading", hasCrmOrganizationAnswered),
    user,
    navSections: buildAdminNavSections(user, crmOrganization, enabledKeys),
    accountLabel: resolveAccountLabel({
      hasPlatformAccess: user?.hasPlatformAccess ?? false,
      crmRoleName: crmOrganization?.viewerRoleName,
      isBrandWorkspaceOwner: isBrandWorkspaceOwner(crmOrganization),
    }),
  };
};

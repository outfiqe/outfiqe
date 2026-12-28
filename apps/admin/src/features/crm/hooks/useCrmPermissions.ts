import { useQuery } from "@tanstack/react-query";

import { crmApi } from "../api/crmApi";
import { CHECKING_ACCESS_REASON, NO_PERMISSION_REASON } from "../constants/blockedReasons";

export const useCrmPermissions = () => {
  const {
    data: organization,
    isLoading,
    isError,
  } = useQuery({
    queryKey: ["crm-organization"],
    queryFn: crmApi.getOrganization,
  });

  const hasPermission = (permissionKey: string) =>
    Boolean(
      organization?.viewerIsSuperAdmin ||
      organization?.viewerPermissionKeys.includes(permissionKey),
    );

  const getBlockedReason = (permissionKey: string): string | undefined => {
    if (hasPermission(permissionKey)) return undefined;
    return isLoading ? CHECKING_ACCESS_REASON : NO_PERMISSION_REASON;
  };

  return { organization, hasPermission, getBlockedReason, isLoading, isError };
};

import { NO_PERMISSION_REASON } from "@/features/crm/constants/blockedReasons";
import { useCrmPermissions } from "@/features/crm/hooks/useCrmPermissions";

import type { BrandPermissionKey } from "../constants/brandPermission.constants";
import { MEMBERS_READ_PERMISSION_KEY } from "../constants/brandStaff.constants";

export const useBrandWorkspaceAccess = () => {
  const { organization, hasPermission, isLoading, isError } = useCrmPermissions();
  const isBrandWorkspace = Boolean(organization?.linkedBrandId);

  const can = (permissionKey: BrandPermissionKey): boolean =>
    isBrandWorkspace && hasPermission(permissionKey);

  const getBlockedReason = (permissionKey: BrandPermissionKey): string | undefined =>
    can(permissionKey) ? undefined : NO_PERMISSION_REASON;

  const isAwaitingBrandOwner = isBrandWorkspace && organization?.isAwaitingBrandOwner === true;
  const isWorkspaceOwner = isBrandWorkspace && Boolean(organization?.viewerIsSuperAdmin);
  const canReadStaff = isBrandWorkspace && hasPermission(MEMBERS_READ_PERMISSION_KEY);

  return {
    isBrandWorkspace,
    isAwaitingBrandOwner,
    isWorkspaceOwner,
    canReadStaff,
    isLoading,
    isError,
    can,
    getBlockedReason,
  };
};

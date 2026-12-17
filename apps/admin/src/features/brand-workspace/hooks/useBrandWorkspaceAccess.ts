import { useCrmPermissions } from "@/features/crm/hooks/useCrmPermissions";

import type { BrandPermissionKey } from "../constants/brandPermission.constants";

export const useBrandWorkspaceAccess = () => {
  const { organization, hasPermission, isLoading, isError } = useCrmPermissions();
  const isBrandWorkspace = Boolean(organization?.linkedBrandId);

  const can = (permissionKey: BrandPermissionKey): boolean =>
    isBrandWorkspace && hasPermission(permissionKey);

  return { isBrandWorkspace, isLoading, isError, can };
};

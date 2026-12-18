import type { Permission } from "@/features/crm/api/crmSchemas";

import {
  BRAND_PERMISSION_AREAS,
  BRAND_PERMISSION_KEY_SET,
  type BrandPermissionArea,
  WORKSPACE_READ_PERMISSION_KEY,
} from "../constants/brandStaff.constants";

export type BrandPermissionAreaGroup = {
  area: BrandPermissionArea;
  permissions: Permission[];
};

export const groupBrandPermissionAreas = (
  availablePermissions: Permission[],
): BrandPermissionAreaGroup[] =>
  BRAND_PERMISSION_AREAS.flatMap((area) => {
    const permissions = area.permissionKeys.flatMap((permissionKey) =>
      availablePermissions.filter((permission) => permission.key === permissionKey),
    );
    return permissions.length > 0 ? [{ area, permissions }] : [];
  });

export const selectBrandPermissionKeys = (permissionKeys: string[]): string[] =>
  permissionKeys.filter((permissionKey) => BRAND_PERMISSION_KEY_SET.has(permissionKey));

export const listRoleAreaLabels = (permissionKeys: string[]): string[] =>
  BRAND_PERMISSION_AREAS.filter(({ permissionKeys: areaKeys }) =>
    areaKeys.some((areaKey) => permissionKeys.includes(areaKey)),
  ).map(({ label }) => label);

export const buildBrandRolePermissionKeys = (
  selectedBrandKeys: string[],
  existingPermissionKeys: string[],
): string[] => {
  const keptWorkspaceKeys = existingPermissionKeys.filter(
    (permissionKey) => !BRAND_PERMISSION_KEY_SET.has(permissionKey),
  );
  return [...new Set([WORKSPACE_READ_PERMISSION_KEY, ...keptWorkspaceKeys, ...selectedBrandKeys])];
};

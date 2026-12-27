import type { Permission } from "@/features/crm/api/crmSchemas";

import {
  BRAND_PERMISSION_SECTIONS,
  type BrandPermissionArea,
  type BrandPermissionSection,
  REQUIRED_VIEW_PERMISSION_KEY,
  ROLE_FORM_AREAS,
  ROLE_FORM_PERMISSION_KEY_SET,
  WORKSPACE_READ_PERMISSION_KEY,
} from "../constants/brandStaff.constants";

export type BrandPermissionAreaGroup = {
  area: BrandPermissionArea;
  permissions: Permission[];
};

export type BrandPermissionSectionGroup = Pick<
  BrandPermissionSection,
  "id" | "heading" | "note"
> & {
  areaGroups: BrandPermissionAreaGroup[];
};

const groupAreas = (
  areas: readonly BrandPermissionArea[],
  availablePermissions: Permission[],
): BrandPermissionAreaGroup[] =>
  areas.flatMap((area) => {
    const permissions = area.permissionKeys.flatMap((permissionKey) =>
      availablePermissions.filter((permission) => permission.key === permissionKey),
    );
    return permissions.length > 0 ? [{ area, permissions }] : [];
  });

export const groupBrandPermissionSections = (
  availablePermissions: Permission[],
): BrandPermissionSectionGroup[] =>
  BRAND_PERMISSION_SECTIONS.flatMap(({ id, heading, note, areas }) => {
    const areaGroups = groupAreas(areas, availablePermissions);
    return areaGroups.length > 0 ? [{ id, heading, note, areaGroups }] : [];
  });

export const selectRoleFormPermissionKeys = (permissionKeys: string[]): string[] =>
  permissionKeys.filter((permissionKey) => ROLE_FORM_PERMISSION_KEY_SET.has(permissionKey));

export const listRoleAreaLabels = (permissionKeys: string[]): string[] =>
  ROLE_FORM_AREAS.filter(({ permissionKeys: areaKeys }) =>
    areaKeys.some((areaKey) => permissionKeys.includes(areaKey)),
  ).map(({ label }) => label);

const listRequiredViewKeys = (permissionKey: string): string[] => {
  const viewKey = REQUIRED_VIEW_PERMISSION_KEY[permissionKey];
  return viewKey === undefined ? [] : [...listRequiredViewKeys(viewKey), viewKey];
};

export const toggleRolePermissionKey = (
  selectedKeys: string[],
  toggledKey: string,
  offeredKeys: ReadonlySet<string>,
): string[] => {
  if (selectedKeys.includes(toggledKey)) {
    return selectedKeys.filter(
      (selectedKey) =>
        selectedKey !== toggledKey && !listRequiredViewKeys(selectedKey).includes(toggledKey),
    );
  }
  const missingViewKeys = listRequiredViewKeys(toggledKey).filter(
    (viewKey) => offeredKeys.has(viewKey) && !selectedKeys.includes(viewKey),
  );
  return [...selectedKeys, ...missingViewKeys, toggledKey];
};

export const buildBrandRolePermissionKeys = (
  selectedFormKeys: string[],
  existingPermissionKeys: string[],
): string[] => {
  const keptWorkspaceKeys = existingPermissionKeys.filter(
    (permissionKey) => !ROLE_FORM_PERMISSION_KEY_SET.has(permissionKey),
  );
  return [...new Set([WORKSPACE_READ_PERMISSION_KEY, ...keptWorkspaceKeys, ...selectedFormKeys])];
};

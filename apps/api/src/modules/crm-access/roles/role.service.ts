import { HTTP_STATUS } from "#constants/http.constants.js";
import { prisma } from "#db/prisma.js";
import { BrandActivityAction } from "#generated/prisma/enums.js";
import { isForeignKeyConstraintError, isUniqueConstraintError } from "#lib/prisma.utils.js";
import { AppError } from "#middlewares/error-handler.js";
import { BRAND_ACTIVITY_TARGET_TYPE } from "#modules/brand-activity/brand-activity.constants.js";
import type { BrandActor } from "#modules/brand-activity/brand-activity.types.js";
import {
  diffTrackedFields,
  hasChanges,
  toAddedField,
  toRemovedField,
} from "#modules/brand-activity/brand-activity.utils.js";

import { recordBrandStaffActivity } from "../crm-access.brand-activity.js";
import { crmAccessErrors } from "../crm-access.errors.js";
import { assertPermissionKeysWithinActorGrant } from "../crm-access.guards.js";
import type {
  ActingPermissionGrant,
  OrganizationRecord,
  PermissionRecord,
  RoleWithPermissions,
  UpdateRoleInput,
} from "../crm-access.types.js";
import { canDeleteRole, findUnselectablePermissionKeys } from "../crm-access.utils.js";
import { crmRoleRepository } from "./role.repository.js";

const TRACKED_ROLE_FIELDS = ["name", "permissionKeys"] as const;

const toTrackedRoleFields = ({ name, permissionKeys }: RoleWithPermissions) => ({
  name,
  permissionKeys: [...permissionKeys].sort(),
});

const assertPermissionKeysSelectable = (
  permissionKeys: string[],
  organization: OrganizationRecord,
): void => {
  const unselectable = findUnselectablePermissionKeys(permissionKeys, organization);
  if (unselectable.length > 0) {
    throw new AppError(
      "INVALID_PERMISSION_KEYS",
      "One or more of the selected permissions can't be granted to a custom role.",
      HTTP_STATUS.BAD_REQUEST,
    );
  }
};

const asRoleNameConflict = (err: unknown): unknown =>
  isUniqueConstraintError(err)
    ? new AppError("ROLE_NAME_TAKEN", "A role with that name already exists.", HTTP_STATUS.CONFLICT)
    : err;

export const crmRoleService = {
  async listPermissions(organization: OrganizationRecord): Promise<PermissionRecord[]> {
    return crmRoleRepository.listPermissions(organization.linkedBrandId !== null);
  },

  async listRoles(organizationId: string): Promise<RoleWithPermissions[]> {
    return crmRoleRepository.listRoles(organizationId);
  },

  async createRole(
    organization: OrganizationRecord,
    input: { name: string; permissionKeys: string[] },
    actingGrant: ActingPermissionGrant,
    actor?: BrandActor,
  ): Promise<RoleWithPermissions> {
    assertPermissionKeysSelectable(input.permissionKeys, organization);
    assertPermissionKeysWithinActorGrant(input.permissionKeys, actingGrant);
    try {
      return await prisma.$transaction(async (tx) => {
        const role = await crmRoleRepository.createRole(
          {
            organizationId: organization.id,
            name: input.name,
            isBuiltIn: false,
            permissionKeys: input.permissionKeys,
          },
          tx,
        );
        await recordBrandStaffActivity(tx, organization, {
          actor,
          action: BrandActivityAction.ROLE_CREATED,
          target: { type: BRAND_ACTIVITY_TARGET_TYPE.STAFF_ROLE, id: role.id },
          changes: {
            name: toAddedField(role.name),
            permissionKeys: toAddedField([...role.permissionKeys].sort()),
          },
        });
        return role;
      });
    } catch (err) {
      throw asRoleNameConflict(err);
    }
  },

  async updateRole(
    organization: OrganizationRecord,
    roleId: string,
    input: UpdateRoleInput,
    actingGrant: ActingPermissionGrant,
    actor?: BrandActor,
  ): Promise<RoleWithPermissions> {
    const role = await crmRoleRepository.findRoleById(organization.id, roleId);
    if (!role) {
      throw crmAccessErrors.roleNotFound();
    }
    if (role.isBuiltIn) {
      throw new AppError(
        "ROLE_IS_BUILT_IN",
        "Built-in roles can't be edited.",
        HTTP_STATUS.FORBIDDEN,
      );
    }
    if (input.permissionKeys !== undefined) {
      assertPermissionKeysSelectable(input.permissionKeys, organization);
      const permissionsNewlyGranted = input.permissionKeys.filter(
        (key) => !role.permissionKeys.includes(key),
      );
      assertPermissionKeysWithinActorGrant(permissionsNewlyGranted, actingGrant);
    }

    try {
      return await prisma.$transaction(async (tx) => {
        const updatedRole = await crmRoleRepository.updateRole(organization.id, roleId, input, tx);
        const changes = diffTrackedFields(
          toTrackedRoleFields(role),
          toTrackedRoleFields(updatedRole),
          TRACKED_ROLE_FIELDS,
        );
        if (hasChanges(changes)) {
          await recordBrandStaffActivity(tx, organization, {
            actor,
            action: BrandActivityAction.ROLE_UPDATED,
            target: { type: BRAND_ACTIVITY_TARGET_TYPE.STAFF_ROLE, id: roleId },
            changes,
          });
        }
        return updatedRole;
      });
    } catch (err) {
      throw asRoleNameConflict(err);
    }
  },

  async deleteRole(
    organization: OrganizationRecord,
    roleId: string,
    actor?: BrandActor,
  ): Promise<void> {
    const role = await crmRoleRepository.findRoleById(organization.id, roleId);
    if (!role) {
      throw crmAccessErrors.roleNotFound();
    }
    if (role.isBuiltIn) {
      throw new AppError(
        "ROLE_IS_BUILT_IN",
        "Built-in roles can't be deleted.",
        HTTP_STATUS.FORBIDDEN,
      );
    }

    const memberCount = await crmRoleRepository.countMembershipsForRole(organization.id, roleId);
    if (!canDeleteRole(role, memberCount)) {
      throw crmAccessErrors.roleInUse();
    }

    try {
      await prisma.$transaction(async (tx) => {
        await crmRoleRepository.deleteRole(organization.id, roleId, tx);
        await recordBrandStaffActivity(tx, organization, {
          actor,
          action: BrandActivityAction.ROLE_DELETED,
          target: { type: BRAND_ACTIVITY_TARGET_TYPE.STAFF_ROLE, id: roleId },
          changes: { name: toRemovedField(role.name) },
        });
      });
    } catch (err) {
      if (isForeignKeyConstraintError(err)) {
        throw crmAccessErrors.roleInUse();
      }
      throw err;
    }
  },
};

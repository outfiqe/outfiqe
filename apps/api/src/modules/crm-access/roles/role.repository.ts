import { prisma } from "#db/prisma.js";
import type { DbClient } from "#types/db.types.js";

import {
  BRAND_WORKSPACE_SELECTABLE_PERMISSION_KEYS,
  SELECTABLE_ROLE_PERMISSION_KEYS,
} from "../crm-access.constants.js";
import { roleWithPermissionsInclude, toRoleWithPermissions } from "../crm-access.query-helpers.js";
import type {
  CreateRoleInput,
  PermissionRecord,
  RoleWithPermissions,
  UpdateRoleInput,
} from "../crm-access.types.js";

export const crmRoleRepository = {
  async listPermissions(includeBrandPermissions: boolean): Promise<PermissionRecord[]> {
    const selectableKeys = includeBrandPermissions
      ? BRAND_WORKSPACE_SELECTABLE_PERMISSION_KEYS
      : SELECTABLE_ROLE_PERMISSION_KEYS;
    return prisma.permission.findMany({
      where: { key: { in: selectableKeys } },
      orderBy: [{ group: "asc" }, { key: "asc" }],
    });
  },

  async createRole(
    input: CreateRoleInput,
    client: DbClient = prisma,
  ): Promise<RoleWithPermissions> {
    const role = await client.role.create({
      data: {
        organizationId: input.organizationId,
        name: input.name,
        isBuiltIn: input.isBuiltIn ?? false,
        permissions: {
          create: input.permissionKeys.map((permissionKey) => ({ permissionKey })),
        },
      },
      include: roleWithPermissionsInclude,
    });
    return toRoleWithPermissions(role);
  },

  async findRoleById(organizationId: string, roleId: string): Promise<RoleWithPermissions | null> {
    const role = await prisma.role.findFirst({
      where: { id: roleId, organizationId },
      include: roleWithPermissionsInclude,
    });
    return role ? toRoleWithPermissions(role) : null;
  },

  async updateRole(
    organizationId: string,
    roleId: string,
    input: UpdateRoleInput,
    client?: DbClient,
  ): Promise<RoleWithPermissions> {
    const applyUpdate = async (tx: DbClient) => {
      if (input.name !== undefined) {
        await tx.role.update({ where: { id: roleId, organizationId }, data: { name: input.name } });
      }
      if (input.permissionKeys !== undefined) {
        await tx.rolePermission.deleteMany({ where: { roleId } });
        await tx.rolePermission.createMany({
          data: input.permissionKeys.map((permissionKey) => ({ roleId, permissionKey })),
        });
      }
      return tx.role.findFirstOrThrow({
        where: { id: roleId, organizationId },
        include: roleWithPermissionsInclude,
      });
    };
    const role = client ? await applyUpdate(client) : await prisma.$transaction(applyUpdate);
    return toRoleWithPermissions(role);
  },

  async deleteRole(
    organizationId: string,
    roleId: string,
    client: DbClient = prisma,
  ): Promise<void> {
    await client.role.delete({ where: { id: roleId, organizationId } });
  },

  async countMembershipsForRole(organizationId: string, roleId: string): Promise<number> {
    return prisma.membership.count({ where: { organizationId, roleId } });
  },

  async listRoles(organizationId: string): Promise<RoleWithPermissions[]> {
    const roles = await prisma.role.findMany({
      where: { organizationId },
      include: roleWithPermissionsInclude,
      orderBy: { name: "asc" },
    });
    return roles.map(toRoleWithPermissions);
  },
};

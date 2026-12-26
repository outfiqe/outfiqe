import { prisma } from "#db/prisma.js";
import { MembershipStatus } from "#generated/prisma/enums.js";

import { BUILT_IN_ROLE_NAME } from "../crm-access.constants.js";
import type { MembershipRecord } from "../crm-access.types.js";

export const crmOrganizationHandoffRepository = {
  async findBuiltInAdminRoleId(organizationId: string): Promise<string | null> {
    const adminRole = await prisma.role.findFirst({
      where: { organizationId, name: BUILT_IN_ROLE_NAME.ADMIN, isBuiltIn: true },
      select: { id: true },
    });
    return adminRole?.id ?? null;
  },

  async activateOwnerAndRevokeLiveTransfers(
    organizationId: string,
    ownerUserId: string,
    adminRoleId: string,
  ): Promise<MembershipRecord> {
    return prisma.$transaction(async (tx) => {
      await tx.ownershipTransferRequest.updateMany({
        where: {
          organizationId,
          acceptedAt: null,
          declinedAt: null,
          revokedAt: null,
          expiresAt: { gt: new Date() },
        },
        data: { revokedAt: new Date() },
      });

      return tx.membership.upsert({
        where: { userId_organizationId: { userId: ownerUserId, organizationId } },
        update: { status: MembershipStatus.ACTIVE, roleId: adminRoleId },
        create: {
          userId: ownerUserId,
          organizationId,
          roleId: adminRoleId,
          status: MembershipStatus.ACTIVE,
        },
      });
    });
  },
};

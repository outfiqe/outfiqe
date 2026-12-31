import { addDays } from "date-fns/addDays";

import { TENANT_ORGANIZATION_SCOPE } from "#constants/organization.constants.js";
import { prisma } from "#db/prisma.js";
import type { Prisma } from "#generated/prisma/client.js";
import { DEFAULT_PIPELINE_STAGES } from "#modules/crm-pipeline/crm-pipeline.constants.js";
import type { DbClient } from "#types/db.types.js";

import {
  BRAND_WORKSPACE_ROLE_PERMISSIONS,
  BUILT_IN_ROLE_NAME,
  BUILT_IN_ROLE_PERMISSIONS,
  CRM_TRIAL_LENGTH_DAYS,
} from "../crm-access.constants.js";
import type {
  CreateOrganizationParams,
  MembershipRecord,
  OrganizationListItem,
  OrganizationRecord,
} from "../crm-access.types.js";
import { deriveOwnerHandoff } from "../crm-access.utils.js";

const LATEST_TRANSFER_REQUEST_COUNT = 1;

const organizationListInclude = {
  linkedBrand: { select: { name: true } },
  subscription: { select: { status: true } },
  _count: { select: { memberships: true } },
  ownershipTransferRequests: {
    orderBy: { createdAt: "desc" },
    take: LATEST_TRANSFER_REQUEST_COUNT,
    select: {
      acceptedAt: true,
      declinedAt: true,
      revokedAt: true,
      expiresAt: true,
      toMembership: { select: { user: { select: { name: true } } } },
    },
  },
} as const;

const toOrganizationListItems = async (
  organizations: Prisma.OrganizationGetPayload<{ include: typeof organizationListInclude }>[],
): Promise<OrganizationListItem[]> => {
  const ownerMemberships = await prisma.membership.findMany({
    where: {
      id: {
        in: organizations.flatMap(({ superAdminMembershipId }) =>
          superAdminMembershipId ? [superAdminMembershipId] : [],
        ),
      },
    },
    select: { id: true, user: { select: { name: true, role: true } } },
  });
  const ownerByMembershipId = new Map(ownerMemberships.map(({ id, user }) => [id, user]));
  const now = new Date();

  return organizations.map(
    ({ linkedBrand, subscription, _count, ownershipTransferRequests, ...organization }) => {
      const headUser = ownerByMembershipId.get(organization.superAdminMembershipId ?? "");
      const [latestRequest] = ownershipTransferRequests;
      return {
        ...organization,
        linkedBrandName: linkedBrand?.name ?? null,
        subscriptionStatus: subscription?.status ?? null,
        memberCount: _count.memberships,
        ownerName: headUser?.name ?? null,
        ownerHandoff: deriveOwnerHandoff({
          linkedBrandId: organization.linkedBrandId,
          headUserRole: headUser?.role ?? null,
          latestTransfer: latestRequest
            ? {
                acceptedAt: latestRequest.acceptedAt,
                declinedAt: latestRequest.declinedAt,
                revokedAt: latestRequest.revokedAt,
                expiresAt: latestRequest.expiresAt,
                recipientName: latestRequest.toMembership.user.name,
              }
            : null,
          now,
        }),
      };
    },
  );
};

const organizationSearchWhere = (searchText: string): Prisma.OrganizationWhereInput => {
  const textMatch = { contains: searchText, mode: "insensitive" } as const;
  return { OR: [{ name: textMatch }, { subdomain: textMatch }] };
};

export const crmOrganizationRepository = {
  async listOrganizations(params: {
    q?: string;
    cursor?: string;
    limit: number;
  }): Promise<OrganizationListItem[]> {
    const organizations = await prisma.organization.findMany({
      where: {
        ...TENANT_ORGANIZATION_SCOPE,
        ...(params.q ? organizationSearchWhere(params.q) : {}),
      },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      take: params.limit + 1,
      ...(params.cursor ? { cursor: { id: params.cursor }, skip: 1 } : {}),
      include: organizationListInclude,
    });
    return toOrganizationListItems(organizations);
  },

  async findOrganizationListItem(organizationId: string): Promise<OrganizationListItem | null> {
    const organization = await prisma.organization.findFirst({
      where: { id: organizationId, ...TENANT_ORGANIZATION_SCOPE },
      include: organizationListInclude,
    });
    if (!organization) return null;

    const [organizationListItem] = await toOrganizationListItems([organization]);
    return organizationListItem ?? null;
  },

  async findPlatformOrganization(): Promise<OrganizationRecord | null> {
    return prisma.organization.findFirst({ where: { isPlatformOrg: true } });
  },

  async findOrganizationByLinkedBrandId(
    brandId: string,
    client: DbClient = prisma,
  ): Promise<OrganizationRecord | null> {
    return client.organization.findUnique({ where: { linkedBrandId: brandId } });
  },

  async findOrganizationBySubdomain(subdomain: string): Promise<OrganizationRecord | null> {
    return prisma.organization.findUnique({ where: { subdomain } });
  },

  async findOrganizationById(
    organizationId: string,
    client: DbClient = prisma,
  ): Promise<OrganizationRecord | null> {
    return client.organization.findUnique({ where: { id: organizationId } });
  },

  async createOrganizationWithClient(
    tx: DbClient,
    input: CreateOrganizationParams,
  ): Promise<{ organization: OrganizationRecord; membership: MembershipRecord }> {
    const organization = await tx.organization.create({
      data: {
        name: input.name,
        subdomain: input.subdomain,
        linkedBrandId: input.linkedBrandId ?? null,
        trialEndsAt:
          input.startsTrial === false ? null : addDays(new Date(), CRM_TRIAL_LENGTH_DAYS),
      },
    });

    const roleDefinitions = [
      ...Object.entries(BUILT_IN_ROLE_PERMISSIONS),
      ...(input.linkedBrandId ? Object.entries(BRAND_WORKSPACE_ROLE_PERMISSIONS) : []),
    ];

    let adminRoleId: string | undefined;
    for (const [roleName, permissionKeys] of roleDefinitions) {
      const role = await tx.role.create({
        data: {
          organizationId: organization.id,
          name: roleName,
          isBuiltIn: true,
          permissions: { create: permissionKeys.map((permissionKey) => ({ permissionKey })) },
        },
      });
      if (roleName === BUILT_IN_ROLE_NAME.ADMIN) adminRoleId = role.id;
    }
    if (!adminRoleId) throw new Error("built-in Admin role was not created");

    await tx.pipelineStage.createMany({
      data: DEFAULT_PIPELINE_STAGES.map((stage) => ({
        organizationId: organization.id,
        name: stage.name,
        sortOrder: stage.sortOrder,
        isWon: stage.isWon,
        isLost: stage.isLost,
      })),
    });

    const membership = await tx.membership.create({
      data: {
        userId: input.superAdminUserId,
        organizationId: organization.id,
        roleId: adminRoleId,
        status: "ACTIVE",
      },
    });

    const superAdminOrganization = await tx.organization.update({
      where: { id: organization.id },
      data: { superAdminMembershipId: membership.id },
    });

    return { organization: superAdminOrganization, membership };
  },

  async createOrganization(
    input: CreateOrganizationParams,
  ): Promise<{ organization: OrganizationRecord; membership: MembershipRecord }> {
    return prisma.$transaction((tx) =>
      crmOrganizationRepository.createOrganizationWithClient(tx, input),
    );
  },

  async updateOrganizationName(organizationId: string, name: string): Promise<OrganizationRecord> {
    return prisma.organization.update({ where: { id: organizationId }, data: { name } });
  },

  async findOrganizationsOwnedByUser(userId: string): Promise<OrganizationRecord[]> {
    const memberships = await prisma.membership.findMany({
      where: { userId },
      select: { id: true },
    });
    const membershipIds = memberships.map((membership) => membership.id);
    if (membershipIds.length === 0) return [];

    return prisma.organization.findMany({
      where: { superAdminMembershipId: { in: membershipIds } },
    });
  },
};

import { prisma } from "#db/prisma.js";
import { MembershipStatus, SubscriptionStatus } from "#generated/prisma/enums.js";
import { runWithDeadlockRetry } from "#lib/prisma.utils.js";

import {
  BRAND_WORKSPACE_FREE_SEAT_LIMIT,
  BRAND_WORKSPACE_FREE_STAFF_SEATS,
} from "../crm-access.constants.js";
import type {
  GrantWorkspaceTrialInput,
  OrganizationRecord,
  TrimmedWorkspaceSeats,
} from "../crm-access.types.js";
import { crmInviteRepository } from "../invites/invite.repository.js";

const brandWorkspaceScope = { isPlatformOrg: false, linkedBrandId: { not: null } } as const;

const neverPaidScope = {
  OR: [{ subscription: { is: null } }, { subscription: { status: SubscriptionStatus.TRIALING } }],
};

export const crmOrganizationTrialRepository = {
  async findBrandWorkspaceStatus(
    organizationId: string,
  ): Promise<(OrganizationRecord & { hasSubscription: boolean }) | null> {
    const organization = await prisma.organization.findFirst({
      where: { id: organizationId, isPlatformOrg: false },
      include: { subscription: { select: { id: true } } },
    });
    if (!organization) return null;

    const { subscription, ...organizationRecord } = organization;
    return { ...organizationRecord, hasSubscription: subscription !== null };
  },

  async grantTrialIfNeverGiven(
    organizationId: string,
    { endsAt, staffSeats, grantedById, grantedAt }: GrantWorkspaceTrialInput,
  ): Promise<boolean> {
    const { count } = await prisma.organization.updateMany({
      where: {
        id: organizationId,
        ...brandWorkspaceScope,
        trialEndsAt: null,
        subscription: { is: null },
      },
      data: {
        trialEndsAt: endsAt,
        trialStaffSeats: staffSeats,
        trialGrantedById: grantedById,
        trialGrantedAt: grantedAt,
        trialEndedEarlyAt: null,
        trialSeatsTrimmedAt: null,
      },
    });
    return count > 0;
  },

  async endRunningTrial(organizationId: string, endedAt: Date): Promise<boolean> {
    const { count } = await prisma.organization.updateMany({
      where: { id: organizationId, ...brandWorkspaceScope, trialEndsAt: { gt: endedAt } },
      data: { trialEndsAt: endedAt, trialEndedEarlyAt: endedAt },
    });
    return count > 0;
  },

  async findOrganizationIdsDueForSeatTrim(now: Date, batchSize: number): Promise<string[]> {
    const organizations = await prisma.organization.findMany({
      where: {
        ...brandWorkspaceScope,
        trialEndsAt: { lte: now },
        trialStaffSeats: { gt: BRAND_WORKSPACE_FREE_STAFF_SEATS },
        trialSeatsTrimmedAt: null,
        ...neverPaidScope,
      },
      orderBy: [{ trialEndsAt: "asc" }, { id: "asc" }],
      take: batchSize,
      select: { id: true },
    });
    return organizations.map(({ id }) => id);
  },

  async trimToFreeTierSeats(organizationId: string): Promise<TrimmedWorkspaceSeats | null> {
    return runWithDeadlockRetry(() =>
      prisma.$transaction(async (tx) => {
        await crmInviteRepository.acquireOrganizationInviteLock(tx, organizationId);

        const organization = await tx.organization.findFirst({
          where: { id: organizationId, ...neverPaidScope },
          select: { superAdminMembershipId: true },
        });
        if (!organization) return null;

        const membershipsBeyondFreeSeats = await tx.membership.findMany({
          where: {
            organizationId,
            status: MembershipStatus.ACTIVE,
            id: { not: organization.superAdminMembershipId ?? undefined },
          },
          orderBy: [{ createdAt: "asc" }, { id: "asc" }],
          skip: BRAND_WORKSPACE_FREE_STAFF_SEATS,
          select: { id: true, user: { select: { id: true, name: true } } },
        });
        await tx.membership.updateMany({
          where: { organizationId, id: { in: membershipsBeyondFreeSeats.map(({ id }) => id) } },
          data: { status: MembershipStatus.DEACTIVATED },
        });

        const activeMembershipCount = await tx.membership.count({
          where: { organizationId, status: MembershipStatus.ACTIVE },
        });
        const seatsLeftForInvites = Math.max(
          BRAND_WORKSPACE_FREE_SEAT_LIMIT - activeMembershipCount,
          0,
        );
        const pendingInvitesBeyondFreeSeats = await tx.organizationInvite.findMany({
          where: {
            organizationId,
            acceptedAt: null,
            revokedAt: null,
            expiresAt: { gt: new Date() },
          },
          orderBy: [{ createdAt: "asc" }, { id: "asc" }],
          skip: seatsLeftForInvites,
          select: { id: true },
        });
        const { count: revokedInviteCount } = await tx.organizationInvite.updateMany({
          where: { id: { in: pendingInvitesBeyondFreeSeats.map(({ id }) => id) } },
          data: { revokedAt: new Date() },
        });

        await tx.organization.update({
          where: { id: organizationId },
          data: { trialSeatsTrimmedAt: new Date() },
        });

        return {
          pausedMembers: membershipsBeyondFreeSeats.map(({ user }) => user),
          revokedInviteCount,
        };
      }),
    );
  },
};

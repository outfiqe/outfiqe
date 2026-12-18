import { env } from "#config/env.config.js";
import { HTTP_STATUS } from "#constants/http.constants.js";
import { prisma } from "#db/prisma.js";
import { crmOrganizationInviteTemplate } from "#email-templates/crm.templates.js";
import { DomainEvents, eventBus } from "#events/event-bus.js";
import { BrandActivityAction } from "#generated/prisma/enums.js";
import { sendEmail } from "#lib/email.utils.js";
import { maskEmailAddress } from "#lib/email-mask.utils.js";
import { generateOpaqueToken, hashToken } from "#lib/opaque-token.utils.js";
import { isUniqueConstraintError, runWithDeadlockRetry } from "#lib/prisma.utils.js";
import logger from "#lib/winston.utils.js";
import { AppError } from "#middlewares/error-handler.js";
import { BRAND_ACTIVITY_TARGET_TYPE } from "#modules/brand-activity/brand-activity.constants.js";
import type { BrandActor } from "#modules/brand-activity/brand-activity.types.js";
import { toAddedField } from "#modules/brand-activity/brand-activity.utils.js";
import { crmBillingRepository } from "#modules/crm-billing/crm-billing.repository.js";
import { userRepository } from "#modules/users/user.repository.js";
import { describeError } from "#redis/redis.utils.js";
import type { DbClient } from "#types/db.types.js";

import { recordBrandStaffActivity } from "../crm-access.brand-activity.js";
import { ORGANIZATION_INVITE_TTL_MS } from "../crm-access.constants.js";
import { crmAccessErrors } from "../crm-access.errors.js";
import { assertPermissionKeysWithinActorGrant } from "../crm-access.guards.js";
import { crmAccessRepository } from "../crm-access.repository.js";
import type {
  ActingPermissionGrant,
  CrmInviteRegistrationInfo,
  MembershipRecord,
  OrganizationInviteRecord,
  OrganizationInviteSummary,
  OrganizationRecord,
  SeatUsage,
} from "../crm-access.types.js";
import {
  buildOrganizationAdminUrl,
  canAccountRoleJoinByInvite,
  resolveSeatLimit,
  toInviteSummary,
} from "../crm-access.utils.js";
import { crmOrganizationRepository } from "../organizations/organization.repository.js";
import { crmRoleRepository } from "../roles/role.repository.js";
import { crmInviteErrors } from "./invite.errors.js";
import { crmInviteRepository } from "./invite.repository.js";

const assertInviteeNotMember = async (
  invitedUserId: string,
  organizationId: string,
  tx: DbClient,
): Promise<void> => {
  const existingMembership = await crmAccessRepository.findMembershipByUserAndOrg(
    invitedUserId,
    organizationId,
    tx,
  );
  if (existingMembership) throw crmInviteErrors.memberExists();
};

const assertNoPendingInvite = async (
  organizationId: string,
  email: string,
  tx: DbClient,
): Promise<void> => {
  const pendingInvite = await crmInviteRepository.findPendingInviteByEmail(
    organizationId,
    email,
    tx,
  );
  if (pendingInvite) throw crmInviteErrors.inviteAlreadyPending();
};

const countSeatsInUse = async (organizationId: string, client: DbClient): Promise<number> => {
  const [activeMemberCount, pendingInviteCount] = await Promise.all([
    crmBillingRepository.countActiveMemberships(organizationId, client),
    crmInviteRepository.countPendingInvites(organizationId, client),
  ]);
  return activeMemberCount + pendingInviteCount;
};

const assertSeatAvailable = async (
  organization: OrganizationRecord,
  tx: DbClient,
): Promise<void> => {
  const subscription = await crmBillingRepository.findSubscriptionByOrganizationId(
    organization.id,
    tx,
  );
  const seatLimit = resolveSeatLimit(organization, subscription);
  if (seatLimit === null) return;

  const seatsInUse = await countSeatsInUse(organization.id, tx);
  if (seatsInUse >= seatLimit) throw crmInviteErrors.seatLimitReached();
};

const sendInviteEmail = async ({
  organization,
  email,
  roleName,
  rawToken,
  inviteeNeedsAccount,
}: {
  organization: OrganizationRecord;
  email: string;
  roleName: string;
  rawToken: string;
  inviteeNeedsAccount: boolean;
}): Promise<void> => {
  const invitePath = inviteeNeedsAccount
    ? `/crm/invites/register?token=${rawToken}`
    : `/crm/invites/accept?token=${rawToken}`;
  const inviteUrl = buildOrganizationAdminUrl(
    organization,
    invitePath,
    env.ADMIN_URL,
    env.TENANT_BASE_DOMAIN,
  );
  const { subject, html } = crmOrganizationInviteTemplate(roleName, inviteUrl);

  try {
    await sendEmail({
      to: email,
      subject,
      body: `You've been invited to the Outfiqe CRM as ${roleName}: ${inviteUrl}`,
      html,
    });
  } catch (error) {
    logger.error(
      `CRM invite email to ${maskEmailAddress(email)} failed to send: ${describeError(error)}`,
    );
  }
};

export const crmInviteService = {
  async writeWithinSeatLimit<Result>(
    organization: OrganizationRecord,
    write: (tx: DbClient) => Promise<Result>,
  ): Promise<Result> {
    return runWithDeadlockRetry(() =>
      prisma.$transaction(async (tx) => {
        await crmInviteRepository.acquireOrganizationInviteLock(tx, organization.id);
        await assertSeatAvailable(organization, tx);
        return write(tx);
      }),
    );
  },

  async getSeatUsage(organization: OrganizationRecord): Promise<SeatUsage> {
    const subscription = await crmBillingRepository.findSubscriptionByOrganizationId(
      organization.id,
    );
    return {
      used: await countSeatsInUse(organization.id, prisma),
      limit: resolveSeatLimit(organization, subscription),
    };
  },

  async listInvites(organizationId: string): Promise<OrganizationInviteSummary[]> {
    const invites = await crmInviteRepository.listInvites(organizationId);
    return invites.map(toInviteSummary);
  },

  async inviteMember(
    organization: OrganizationRecord,
    email: string,
    roleId: string,
    invitedById: string,
    actingGrant: ActingPermissionGrant,
    actor?: BrandActor,
  ): Promise<void> {
    const role = await crmRoleRepository.findRoleById(organization.id, roleId);
    if (!role) throw crmInviteErrors.roleNotFound();
    assertPermissionKeysWithinActorGrant(role.permissionKeys, actingGrant);

    const invitedUser = await userRepository.findByEmail(email);
    if (invitedUser && !canAccountRoleJoinByInvite(organization, invitedUser.role)) {
      throw organization.linkedBrandId
        ? crmInviteErrors.inviteeNotEligibleForBrandWorkspace()
        : crmInviteErrors.emailInUse();
    }

    const rawToken = generateOpaqueToken();

    await runWithDeadlockRetry(() =>
      prisma.$transaction(async (tx) => {
        await crmInviteRepository.acquireOrganizationInviteLock(tx, organization.id);

        if (invitedUser) await assertInviteeNotMember(invitedUser.id, organization.id, tx);
        await assertNoPendingInvite(organization.id, email, tx);
        await assertSeatAvailable(organization, tx);

        const invite = await crmInviteRepository.createInvite(
          {
            organizationId: organization.id,
            email,
            roleId,
            tokenHash: hashToken(rawToken),
            expiresAt: new Date(Date.now() + ORGANIZATION_INVITE_TTL_MS),
            invitedById,
          },
          tx,
        );
        await recordBrandStaffActivity(tx, organization, {
          actor,
          action: BrandActivityAction.STAFF_INVITED,
          target: { type: BRAND_ACTIVITY_TARGET_TYPE.STAFF_INVITE, id: invite.id },
          changes: { email: toAddedField(maskEmailAddress(email)), role: toAddedField(role.name) },
        });
      }),
    );

    await sendInviteEmail({
      organization,
      email,
      roleName: role.name,
      rawToken,
      inviteeNeedsAccount: !invitedUser,
    });

    logger.info(`CRM invite sent to ${maskEmailAddress(email)} by ${invitedById}`);
  },

  async revokeInvite(
    organization: OrganizationRecord,
    inviteId: string,
    actor?: BrandActor,
  ): Promise<void> {
    await prisma.$transaction(async (tx) => {
      await crmInviteRepository.revokeInvite(organization.id, inviteId, tx);
      await recordBrandStaffActivity(tx, organization, {
        actor,
        action: BrandActivityAction.STAFF_INVITE_REVOKED,
        target: { type: BRAND_ACTIVITY_TARGET_TYPE.STAFF_INVITE, id: inviteId },
      });
    });
  },

  async findAcceptableInvite(rawToken: string): Promise<OrganizationInviteRecord> {
    const invite = await crmInviteRepository.findInviteByTokenHash(hashToken(rawToken));
    if (!invite) {
      throw new AppError("INVITE_INVALID", "This invite link is invalid.", HTTP_STATUS.NOT_FOUND);
    }
    if (invite.acceptedAt || invite.revokedAt || invite.expiresAt.getTime() <= Date.now()) {
      throw new AppError(
        "INVITE_INVALID",
        "This invite link has expired or was already used.",
        HTTP_STATUS.CONFLICT,
      );
    }
    return invite;
  },

  async getInviteRegistrationInfo(rawToken: string): Promise<CrmInviteRegistrationInfo> {
    const invite = await crmInviteService.findAcceptableInvite(rawToken);
    const [organization, role, existingUser] = await Promise.all([
      crmOrganizationRepository.findOrganizationById(invite.organizationId),
      crmRoleRepository.findRoleById(invite.organizationId, invite.roleId),
      userRepository.findByEmail(invite.email),
    ]);
    return {
      email: invite.email,
      organizationName: organization?.name ?? "",
      roleName: role?.name ?? "",
      requiresRegistration: !existingUser,
    };
  },

  async attachMembershipForInvite(
    invite: OrganizationInviteRecord,
    acceptingUserId: string,
    client: DbClient,
    ipAddress: string | null,
  ): Promise<MembershipRecord> {
    const membership = await crmInviteRepository.acceptInviteWithClient(
      invite,
      acceptingUserId,
      client,
    );
    const organization = await crmOrganizationRepository.findOrganizationById(
      invite.organizationId,
      client,
    );
    if (!organization) throw new Error("accepted invite belongs to a missing organization");

    const role = await crmRoleRepository.findRoleById(invite.organizationId, invite.roleId);
    await recordBrandStaffActivity(client, organization, {
      actor: { userId: acceptingUserId, ipAddress },
      action: BrandActivityAction.STAFF_JOINED,
      target: { type: BRAND_ACTIVITY_TARGET_TYPE.STAFF_MEMBER, id: membership.id },
      changes: { role: toAddedField(role?.name) },
    });
    return membership;
  },

  async announceMemberJoined(membership: MembershipRecord): Promise<void> {
    await eventBus.publish(DomainEvents.CRM_MEMBER_JOINED, {
      organizationId: membership.organizationId,
      membershipId: membership.id,
      userId: membership.userId,
    });
  },

  async acceptInvite(
    rawToken: string,
    acceptingUserId: string,
    ipAddress: string | null,
  ): Promise<MembershipRecord> {
    const invite = await crmInviteService.findAcceptableInvite(rawToken);

    const acceptingUser = await userRepository.findById(acceptingUserId);
    if (!acceptingUser || acceptingUser.email.toLowerCase() !== invite.email.toLowerCase()) {
      throw new AppError(
        "INVITE_EMAIL_MISMATCH",
        "This invite was sent to a different account.",
        HTTP_STATUS.FORBIDDEN,
      );
    }

    const organization = await crmOrganizationRepository.findOrganizationById(
      invite.organizationId,
    );
    if (!organization) {
      throw new AppError("INVITE_INVALID", "This invite link is invalid.", HTTP_STATUS.NOT_FOUND);
    }
    if (!canAccountRoleJoinByInvite(organization, acceptingUser.role)) {
      throw organization.linkedBrandId
        ? crmAccessErrors.inviteNeedsShopperAccount()
        : crmAccessErrors.inviteNeedsStaffAccount();
    }

    const existingMembership = await crmAccessRepository.findMembershipByUserAndOrg(
      acceptingUserId,
      invite.organizationId,
    );
    if (existingMembership) {
      throw crmAccessErrors.memberExists();
    }

    let membership: MembershipRecord;
    try {
      membership = await runWithDeadlockRetry(() =>
        prisma.$transaction((tx) =>
          crmInviteService.attachMembershipForInvite(invite, acceptingUserId, tx, ipAddress),
        ),
      );
    } catch (err) {
      if (isUniqueConstraintError(err)) {
        throw crmAccessErrors.memberExists();
      }
      throw err;
    }

    await crmInviteService.announceMemberJoined(membership);
    return membership;
  },
};

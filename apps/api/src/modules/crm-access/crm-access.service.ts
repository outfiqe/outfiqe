import { HTTP_STATUS } from "#constants/http.constants.js";
import { prisma } from "#db/prisma.js";
import { DomainEvents, eventBus } from "#events/event-bus.js";
import { BrandActivityAction, MembershipStatus } from "#generated/prisma/enums.js";
import { AppError } from "#middlewares/error-handler.js";
import { BRAND_ACTIVITY_TARGET_TYPE } from "#modules/brand-activity/brand-activity.constants.js";
import type { BrandActor } from "#modules/brand-activity/brand-activity.types.js";
import { diffTrackedFields } from "#modules/brand-activity/brand-activity.utils.js";
import { platformAccessService } from "#modules/platform-access/platform-access.service.js";
import type { DbClient } from "#types/db.types.js";

import { recordBrandStaffActivity } from "./crm-access.brand-activity.js";
import { MAX_MY_WORKSPACES } from "./crm-access.constants.js";
import { crmAccessErrors } from "./crm-access.errors.js";
import { assertPermissionKeysWithinActorGrant } from "./crm-access.guards.js";
import { crmAccessRepository } from "./crm-access.repository.js";
import { announceBrandStaffAccessChanges } from "./crm-access.staff-alerts.js";
import type {
  ActingPermissionGrant,
  MembershipRecord,
  MembershipSummary,
  MyWorkspaceSummary,
  OrganizationRecord,
} from "./crm-access.types.js";
import {
  isAwaitingBrandOwner,
  toMembershipSummary,
  toMyWorkspaceSummary,
} from "./crm-access.utils.js";
import { crmInviteService } from "./invites/invite.service.js";
import { crmOrganizationService } from "./organizations/organization.service.js";
import { crmOrganizationHandoffService } from "./organizations/organization-handoff.service.js";
import { crmOrganizationTrialService } from "./organizations/organization-trial.service.js";
import { crmOwnershipTransferService } from "./ownership-transfer/ownership-transfer.service.js";
import { crmRoleRepository } from "./roles/role.repository.js";
import { crmRoleService } from "./roles/role.service.js";

const recordMembershipChanges = async (
  tx: DbClient,
  organization: OrganizationRecord,
  {
    previousMembership,
    previousRoleName,
    newRoleName,
    updatedMembership,
    actor,
  }: {
    previousMembership: MembershipRecord;
    previousRoleName: string | undefined;
    newRoleName: string | undefined;
    updatedMembership: MembershipRecord;
    actor: BrandActor | undefined;
  },
): Promise<void> => {
  const target = {
    type: BRAND_ACTIVITY_TARGET_TYPE.STAFF_MEMBER,
    id: updatedMembership.id,
  };

  if (updatedMembership.roleId !== previousMembership.roleId) {
    await recordBrandStaffActivity(tx, organization, {
      actor,
      action: BrandActivityAction.STAFF_ROLE_CHANGED,
      target,
      changes: diffTrackedFields({ role: previousRoleName }, { role: newRoleName }, ["role"]),
    });
  }

  const wasActive = previousMembership.status === MembershipStatus.ACTIVE;
  const isActive = updatedMembership.status === MembershipStatus.ACTIVE;
  if (wasActive && !isActive) {
    await recordBrandStaffActivity(tx, organization, {
      actor,
      action: BrandActivityAction.STAFF_REMOVED,
      target,
    });
  }
  if (!wasActive && isActive) {
    await recordBrandStaffActivity(tx, organization, {
      actor,
      action: BrandActivityAction.STAFF_REACTIVATED,
      target,
    });
  }
};

export const crmAccessService = {
  async resolveHasPlatformAccess(userId: string): Promise<boolean> {
    const { hasStaffAccess } = await platformAccessService.resolveAccess(userId);
    return hasStaffAccess;
  },

  async isOrganizationAwaitingBrandOwner({
    linkedBrandId,
    superAdminMembershipId,
  }: Pick<OrganizationRecord, "linkedBrandId" | "superAdminMembershipId">): Promise<boolean> {
    if (!linkedBrandId || !superAdminMembershipId) return false;
    const headUserRole = await crmAccessRepository.findMembershipUserRole(superAdminMembershipId);
    return isAwaitingBrandOwner({ linkedBrandId, headUserRole });
  },

  async findHomeTenantSubdomain(userId: string): Promise<string | null> {
    return crmAccessRepository.findHomeTenantSubdomain(userId);
  },

  async listMyWorkspaces(userId: string): Promise<MyWorkspaceSummary[]> {
    const workspaces = await crmAccessRepository.listActiveWorkspaces(userId, MAX_MY_WORKSPACES);
    return workspaces.map(toMyWorkspaceSummary);
  },

  async findOrganizationById(organizationId: string): Promise<OrganizationRecord | null> {
    return crmAccessRepository.findOrganizationById(organizationId);
  },

  async resolveHasCrmAccess(userId: string): Promise<boolean> {
    return crmAccessRepository.hasActiveMembership(userId);
  },

  async grantPlatformStaffMembership(
    userId: string,
    roleId: string,
    client?: DbClient,
  ): Promise<MembershipRecord | null> {
    return crmAccessRepository.grantPlatformStaffMembership(userId, roleId, client);
  },

  async listMembers(organization: OrganizationRecord): Promise<MembershipSummary[]> {
    const memberships = await crmAccessRepository.listMemberships(organization.id);
    return memberships.map((membership) =>
      toMembershipSummary(membership, organization.superAdminMembershipId),
    );
  },

  async updateMembership(
    organization: OrganizationRecord,
    actingMembershipId: string,
    membershipId: string,
    data: { roleId?: string; status?: MembershipStatus },
    actingGrant: ActingPermissionGrant,
    actor?: BrandActor,
  ): Promise<MembershipRecord> {
    if (membershipId === actingMembershipId) {
      throw new AppError(
        "MEMBERSHIP_SELF_UPDATE_FORBIDDEN",
        "You can't change your own role or access. Ask another admin to do it.",
        HTTP_STATUS.FORBIDDEN,
      );
    }

    if (organization.superAdminMembershipId === membershipId) {
      throw new AppError(
        "SUPERADMIN_MEMBERSHIP_LOCKED",
        "The SUPERADMIN membership can't be edited this way. Use ownership transfer instead.",
        HTTP_STATUS.FORBIDDEN,
      );
    }

    const membership = await crmAccessRepository.findMembershipById(organization.id, membershipId);
    if (!membership) {
      throw crmAccessErrors.membershipNotFound();
    }

    let newRoleName: string | undefined;
    if (data.roleId) {
      const role = await crmRoleRepository.findRoleById(organization.id, data.roleId);
      if (!role) {
        throw crmAccessErrors.roleNotFound();
      }
      assertPermissionKeysWithinActorGrant(role.permissionKeys, actingGrant);
      newRoleName = role.name;
    }

    const previousRole =
      data.roleId && data.roleId !== membership.roleId
        ? await crmRoleRepository.findRoleById(organization.id, membership.roleId)
        : null;
    const applyUpdate = async (tx: DbClient): Promise<MembershipRecord> => {
      const updated = await crmAccessRepository.updateMembership(
        organization.id,
        membershipId,
        data,
        tx,
      );
      await recordMembershipChanges(tx, organization, {
        previousMembership: membership,
        previousRoleName: previousRole?.name,
        newRoleName,
        updatedMembership: updated,
        actor,
      });
      return updated;
    };

    const isReactivation =
      data.status === MembershipStatus.ACTIVE && membership.status !== MembershipStatus.ACTIVE;
    const updatedMembership = isReactivation
      ? await crmInviteService.writeWithinSeatLimit(organization, applyUpdate)
      : await prisma.$transaction(applyUpdate);

    const hasLostAccess =
      membership.status === MembershipStatus.ACTIVE &&
      updatedMembership.status !== MembershipStatus.ACTIVE;
    if (hasLostAccess) {
      await eventBus.publish(DomainEvents.CRM_MEMBERSHIP_ENDED, {
        organizationId: organization.id,
        userId: membership.userId,
      });
    }

    await announceBrandStaffAccessChanges(organization, {
      previousMembership: membership,
      updatedMembership,
      newRoleName,
      actor,
    });

    return updatedMembership;
  },

  ...crmOrganizationService,

  ...crmOrganizationTrialService,

  ...crmOrganizationHandoffService,

  ...crmRoleService,

  ...crmInviteService,

  ...crmOwnershipTransferService,
};

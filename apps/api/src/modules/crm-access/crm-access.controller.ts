import type { Request, Response } from "express";

import { HTTP_STATUS } from "#constants/http.constants.js";
import { CrmAuditAction } from "#generated/prisma/enums.js";
import { sendSuccess } from "#lib/api-response.utils.js";
import { requireAuthPrincipal } from "#middlewares/require-auth.js";
import { validated } from "#middlewares/validate.js";
import { buildBrandActor } from "#modules/brand-activity/brand-activity.utils.js";
import { AUDIT_TARGET_TYPE } from "#modules/crm-audit/crm-audit.constants.js";
import { crmAudit } from "#modules/crm-audit/crm-audit.service.js";
import { buildAuditActor } from "#modules/crm-audit/crm-audit.utils.js";
import { crmBillingService } from "#modules/crm-billing/crm-billing.service.js";
import { getPlatformPrincipal } from "#modules/platform-access/platform-access.middleware.js";
import { PLATFORM_AUDIT_ACTION } from "#modules/platform-audit/platform-audit.constants.js";
import { platformAudit } from "#modules/platform-audit/platform-audit.service.js";
import { platformFeaturesService } from "#modules/platform-features/platform-features.service.js";
import { platformImpersonationService } from "#modules/platform-impersonation/platform-impersonation.service.js";

import { getCrmMembership, getResolvedOrganization } from "./crm-access.middleware.js";
import type {
  AcceptOrganizationInviteBody,
  CreateOrganizationBody,
  CreateOrganizationInviteBody,
  CreateOwnershipTransferBody,
  CreateRoleBody,
  GrantOrganizationTrialBody,
  InviteIdParams,
  ListOrganizationsQuery,
  MembershipIdParams,
  OrganizationIdParams,
  OwnershipTransferIdParams,
  RoleIdParams,
  SuggestOrganizationQuery,
  UpdateMembershipBody,
  UpdateOrganizationBody,
  UpdateRoleBody,
} from "./crm-access.schemas.js";
import { crmAccessService } from "./crm-access.service.js";
import { toActingPermissionGrant, toOrganizationWithViewerContext } from "./crm-access.utils.js";

const WORKSPACE_AUDIT_TARGET_TYPE = "workspace";

export const crmAccessController = {
  async createOrganization(_req: Request, res: Response) {
    const { name, subdomain, targetOwnerUserId, linkedBrandId } =
      validated.body<CreateOrganizationBody>(res);
    const principal = requireAuthPrincipal(res);

    const organization = await crmAccessService.createOrganization({
      name,
      subdomain,
      creatingUserId: principal.userId,
      targetOwnerUserId,
      linkedBrandId,
    });
    sendSuccess(res, organization, "Organization created.", HTTP_STATUS.CREATED);
  },

  async grantOrganizationTrial(req: Request, res: Response) {
    const { organizationId } = validated.params<OrganizationIdParams>(res);
    const { days, staffSeats } = validated.body<GrantOrganizationTrialBody>(res);
    const { actorUserId } = getPlatformPrincipal(res);

    const { organization } = await crmAccessService.grantWorkspaceTrial(
      organizationId,
      { days, staffSeats },
      actorUserId,
    );
    await platformAudit.record({
      actorUserId,
      action: PLATFORM_AUDIT_ACTION.WORKSPACE_TRIAL_GRANTED,
      summary: `Gave ${organization.name} a free trial of ${days} days with ${staffSeats} staff seats`,
      organizationId,
      targetType: WORKSPACE_AUDIT_TARGET_TYPE,
      targetId: organizationId,
      ipAddress: req.ip ?? null,
      metadata: {
        previousTrialEndsAt: null,
        trialEndsAt: organization.trialEndsAt?.toISOString() ?? null,
        days,
        staffSeats,
      },
    });
    sendSuccess(res, organization, "Free trial given.");
  },

  async endOrganizationTrial(req: Request, res: Response) {
    const { organizationId } = validated.params<OrganizationIdParams>(res);
    const { actorUserId } = getPlatformPrincipal(res);

    const { organization, previousTrialEndsAt, trimmedSeats } =
      await crmAccessService.endWorkspaceTrial(organizationId);
    await platformAudit.record({
      actorUserId,
      action: PLATFORM_AUDIT_ACTION.WORKSPACE_TRIAL_ENDED,
      summary: `Ended the free trial of ${organization.name} early`,
      organizationId,
      targetType: WORKSPACE_AUDIT_TARGET_TYPE,
      targetId: organizationId,
      ipAddress: req.ip ?? null,
      metadata: {
        previousTrialEndsAt: previousTrialEndsAt?.toISOString() ?? null,
        trialEndsAt: organization.trialEndsAt?.toISOString() ?? null,
        pausedMemberCount: trimmedSeats?.pausedMembers.length ?? 0,
        revokedInviteCount: trimmedSeats?.revokedInviteCount ?? 0,
      },
    });
    sendSuccess(res, organization, "Free trial ended.");
  },

  async sendOrganizationOwnerHandoff(req: Request, res: Response) {
    const { organizationId } = validated.params<OrganizationIdParams>(res);
    const { actorUserId } = getPlatformPrincipal(res);

    const organization = await crmAccessService.sendWorkspaceToBrandOwner(organizationId);
    await platformAudit.record({
      actorUserId,
      action: PLATFORM_AUDIT_ACTION.WORKSPACE_OWNER_HANDOFF_SENT,
      summary: `Sent ${organization.name} to its brand owner to take over`,
      organizationId,
      targetType: WORKSPACE_AUDIT_TARGET_TYPE,
      targetId: organizationId,
      ipAddress: req.ip ?? null,
      metadata: {
        ownerName: organization.ownerHandoff?.ownerName ?? null,
        expiresAt: organization.ownerHandoff?.expiresAt?.toISOString() ?? null,
      },
    });
    sendSuccess(res, organization, "Sent to the brand owner.");
  },

  async suggestOrganization(_req: Request, res: Response) {
    const { brandId } = validated.query<SuggestOrganizationQuery>(res);

    const suggestion = await crmAccessService.suggestOrganizationFromBrand(brandId);
    sendSuccess(res, suggestion, "Organization creation suggestion.");
  },

  async listOrganizations(_req: Request, res: Response) {
    const { cursor, limit } = validated.query<ListOrganizationsQuery>(res);
    const page = await crmAccessService.listOrganizations({ cursor, limit });
    sendSuccess(res, page, "Organizations.");
  },

  async listMyWorkspaces(_req: Request, res: Response) {
    const { userId } = requireAuthPrincipal(res);
    const workspaces = await crmAccessService.listMyWorkspaces(userId);
    sendSuccess(res, workspaces, "Your workspaces.");
  },

  async getOrganization(_req: Request, res: Response) {
    const organization = getResolvedOrganization(res);
    const membership = getCrmMembership(res);
    const [
      pendingOwnershipTransfer,
      advancedFeaturesEnabled,
      features,
      activeImpersonation,
      awaitingBrandOwner,
    ] = await Promise.all([
      crmAccessService.getPendingOwnershipTransfer(organization.id),
      crmBillingService.resolveAdvancedFeaturesForOrganization(organization),
      platformFeaturesService.featureMap(organization.id),
      platformImpersonationService.findActiveForOrganization(organization.id),
      crmAccessService.isOrganizationAwaitingBrandOwner(organization),
    ]);
    sendSuccess(
      res,
      toOrganizationWithViewerContext(
        organization,
        membership,
        pendingOwnershipTransfer,
        advancedFeaturesEnabled,
        features,
        activeImpersonation,
        requireAuthPrincipal(res).impersonation !== undefined,
        awaitingBrandOwner,
      ),
      "CRM organization.",
    );
  },

  async listImpersonationLog(_req: Request, res: Response) {
    const organization = getResolvedOrganization(res);
    const entries = await platformImpersonationService.tenantLog(organization.id);
    sendSuccess(res, entries, "Impersonation activity for this organization.");
  },

  async endImpersonation(_req: Request, res: Response) {
    const organization = getResolvedOrganization(res);
    const principal = requireAuthPrincipal(res);
    const endedCount = await platformImpersonationService.endAllForOrganization(
      organization.id,
      principal.userId,
    );
    sendSuccess(res, { endedCount }, "Support sessions ended.");
  },

  async listPermissions(_req: Request, res: Response) {
    const organization = getResolvedOrganization(res);
    const permissions = await crmAccessService.listPermissions(organization);
    sendSuccess(res, permissions, "CRM permission catalog.");
  },

  async listRoles(_req: Request, res: Response) {
    const organization = getResolvedOrganization(res);
    const roles = await crmAccessService.listRoles(organization.id);
    sendSuccess(res, roles, "CRM roles.");
  },

  async createRole(req: Request, res: Response) {
    const { name, permissionKeys } = validated.body<CreateRoleBody>(res);
    const organization = getResolvedOrganization(res);
    const actingMembership = getCrmMembership(res);

    const role = await crmAccessService.createRole(
      organization,
      { name, permissionKeys },
      toActingPermissionGrant(organization, actingMembership),
      buildBrandActor(req, res),
    );
    await crmAudit.record({
      organizationId: organization.id,
      action: CrmAuditAction.ROLE_CREATED,
      summary: `Created role "${role.name}"`,
      actor: buildAuditActor(req, res),
      target: { type: AUDIT_TARGET_TYPE.ROLE, id: role.id },
      metadata: { permissionCount: role.permissionKeys.length },
    });
    sendSuccess(res, role, "Role created.", HTTP_STATUS.CREATED);
  },

  async updateRole(req: Request, res: Response) {
    const { roleId } = validated.params<RoleIdParams>(res);
    const body = validated.body<UpdateRoleBody>(res);
    const organization = getResolvedOrganization(res);
    const actingMembership = getCrmMembership(res);

    const role = await crmAccessService.updateRole(
      organization,
      roleId,
      body,
      toActingPermissionGrant(organization, actingMembership),
      buildBrandActor(req, res),
    );
    await crmAudit.record({
      organizationId: organization.id,
      action: CrmAuditAction.ROLE_UPDATED,
      summary: `Updated role "${role.name}"`,
      actor: buildAuditActor(req, res),
      target: { type: AUDIT_TARGET_TYPE.ROLE, id: role.id },
      metadata: {
        renamed: body.name !== undefined,
        permissionsChanged: body.permissionKeys !== undefined,
      },
    });
    sendSuccess(res, role, "Role updated.");
  },

  async deleteRole(req: Request, res: Response) {
    const { roleId } = validated.params<RoleIdParams>(res);
    const organization = getResolvedOrganization(res);

    await crmAccessService.deleteRole(organization, roleId, buildBrandActor(req, res));
    await crmAudit.record({
      organizationId: organization.id,
      action: CrmAuditAction.ROLE_DELETED,
      summary: "Deleted a custom role",
      actor: buildAuditActor(req, res),
      target: { type: AUDIT_TARGET_TYPE.ROLE, id: roleId },
    });
    sendSuccess(res, null, "Role deleted.");
  },

  async updateOrganization(req: Request, res: Response) {
    const { name } = validated.body<UpdateOrganizationBody>(res);
    const organization = getResolvedOrganization(res);

    const updated = await crmAccessService.updateOrganization(organization, { name });
    await crmAudit.record({
      organizationId: organization.id,
      action: CrmAuditAction.ORGANIZATION_RENAMED,
      summary: `Renamed the organization to "${updated.name}"`,
      actor: buildAuditActor(req, res),
      target: { type: AUDIT_TARGET_TYPE.ORGANIZATION, id: organization.id },
      metadata: { previousName: organization.name },
    });
    sendSuccess(res, updated, "Organization updated.");
  },

  async listMembers(_req: Request, res: Response) {
    const organization = getResolvedOrganization(res);
    const members = await crmAccessService.listMembers(organization);
    sendSuccess(res, members, "CRM members.");
  },

  async updateMember(req: Request, res: Response) {
    const { membershipId } = validated.params<MembershipIdParams>(res);
    const body = validated.body<UpdateMembershipBody>(res);
    const organization = getResolvedOrganization(res);
    const actingMembership = getCrmMembership(res);

    const membership = await crmAccessService.updateMembership(
      organization,
      actingMembership.id,
      membershipId,
      body,
      toActingPermissionGrant(organization, actingMembership),
      buildBrandActor(req, res),
    );
    await crmAudit.record({
      organizationId: organization.id,
      action:
        body.roleId !== undefined
          ? CrmAuditAction.MEMBER_ROLE_CHANGED
          : CrmAuditAction.MEMBER_STATUS_CHANGED,
      summary:
        body.roleId !== undefined
          ? "Changed a member's role"
          : `Set a member's status to ${body.status}`,
      actor: buildAuditActor(req, res),
      target: { type: AUDIT_TARGET_TYPE.MEMBERSHIP, id: membershipId },
      metadata: { ...(body.status ? { status: body.status } : {}) },
    });
    sendSuccess(res, membership, "Member updated.");
  },

  async listInvites(_req: Request, res: Response) {
    const organization = getResolvedOrganization(res);
    const invites = await crmAccessService.listInvites(organization.id);
    sendSuccess(res, invites, "Pending CRM invites.");
  },

  async createInvite(req: Request, res: Response) {
    const { email, roleId } = validated.body<CreateOrganizationInviteBody>(res);
    const principal = requireAuthPrincipal(res);
    const organization = getResolvedOrganization(res);
    const actingMembership = getCrmMembership(res);

    await crmAccessService.inviteMember(
      organization,
      email,
      roleId,
      principal.userId,
      toActingPermissionGrant(organization, actingMembership),
      buildBrandActor(req, res),
    );
    await crmAudit.record({
      organizationId: organization.id,
      action: CrmAuditAction.INVITE_SENT,
      summary: `Invited ${email}`,
      actor: buildAuditActor(req, res),
      target: { type: AUDIT_TARGET_TYPE.INVITE, id: null },
      metadata: { email, roleId },
    });
    sendSuccess(res, null, "Invite sent.", HTTP_STATUS.CREATED);
  },

  async revokeInvite(req: Request, res: Response) {
    const { inviteId } = validated.params<InviteIdParams>(res);
    const organization = getResolvedOrganization(res);

    await crmAccessService.revokeInvite(organization, inviteId, buildBrandActor(req, res));
    await crmAudit.record({
      organizationId: organization.id,
      action: CrmAuditAction.INVITE_REVOKED,
      summary: "Revoked a pending invite",
      actor: buildAuditActor(req, res),
      target: { type: AUDIT_TARGET_TYPE.INVITE, id: inviteId },
    });
    sendSuccess(res, null, "Invite revoked.");
  },

  async acceptInvite(req: Request, res: Response) {
    const { token } = validated.body<AcceptOrganizationInviteBody>(res);
    const principal = requireAuthPrincipal(res);

    const membership = await crmAccessService.acceptInvite(token, principal.userId, req.ip ?? null);
    await crmAudit.record({
      organizationId: membership.organizationId,
      action: CrmAuditAction.INVITE_ACCEPTED,
      summary: "Accepted a CRM invite",
      actor: {
        actorUserId: principal.userId,
        actorMembershipId: membership.id,
        ipAddress: req.ip ?? null,
      },
      target: { type: AUDIT_TARGET_TYPE.MEMBERSHIP, id: membership.id },
    });
    sendSuccess(res, membership, "CRM access granted.", HTTP_STATUS.CREATED);
  },

  async createOwnershipTransfer(req: Request, res: Response) {
    const { toMembershipId, removeSenderMembership } =
      validated.body<CreateOwnershipTransferBody>(res);
    const organization = getResolvedOrganization(res);
    const membership = getCrmMembership(res);

    await crmAccessService.createOwnershipTransfer(
      organization,
      membership.id,
      toMembershipId,
      removeSenderMembership,
    );
    await crmAudit.record({
      organizationId: organization.id,
      action: CrmAuditAction.OWNERSHIP_TRANSFER_REQUESTED,
      summary: "Requested an ownership transfer",
      actor: buildAuditActor(req, res),
      target: { type: AUDIT_TARGET_TYPE.OWNERSHIP_TRANSFER, id: toMembershipId },
      metadata: { removeSenderMembership },
    });
    sendSuccess(res, null, "Ownership transfer requested.", HTTP_STATUS.CREATED);
  },

  async acceptOwnershipTransfer(req: Request, res: Response) {
    const { requestId } = validated.params<OwnershipTransferIdParams>(res);
    const organization = getResolvedOrganization(res);
    const principal = requireAuthPrincipal(res);

    await crmAccessService.acceptOwnershipTransfer(organization, requestId, principal.userId);
    await crmAudit.record({
      organizationId: organization.id,
      action: CrmAuditAction.OWNERSHIP_TRANSFER_ACCEPTED,
      summary: "Accepted an ownership transfer",
      actor: { actorUserId: principal.userId, actorMembershipId: null, ipAddress: req.ip ?? null },
      target: { type: AUDIT_TARGET_TYPE.OWNERSHIP_TRANSFER, id: requestId },
    });
    sendSuccess(res, null, "Ownership transfer accepted.");
  },

  async declineOwnershipTransfer(req: Request, res: Response) {
    const { requestId } = validated.params<OwnershipTransferIdParams>(res);
    const organization = getResolvedOrganization(res);
    const principal = requireAuthPrincipal(res);

    await crmAccessService.declineOwnershipTransfer(organization, requestId, principal.userId);
    await crmAudit.record({
      organizationId: organization.id,
      action: CrmAuditAction.OWNERSHIP_TRANSFER_DECLINED,
      summary: "Declined an ownership transfer",
      actor: { actorUserId: principal.userId, actorMembershipId: null, ipAddress: req.ip ?? null },
      target: { type: AUDIT_TARGET_TYPE.OWNERSHIP_TRANSFER, id: requestId },
    });
    sendSuccess(res, null, "Ownership transfer declined.");
  },

  async revokeOwnershipTransfer(req: Request, res: Response) {
    const { requestId } = validated.params<OwnershipTransferIdParams>(res);
    const organization = getResolvedOrganization(res);

    await crmAccessService.revokeOwnershipTransfer(organization, requestId);
    await crmAudit.record({
      organizationId: organization.id,
      action: CrmAuditAction.OWNERSHIP_TRANSFER_REVOKED,
      summary: "Revoked a pending ownership transfer",
      actor: buildAuditActor(req, res),
      target: { type: AUDIT_TARGET_TYPE.OWNERSHIP_TRANSFER, id: requestId },
    });
    sendSuccess(res, null, "Ownership transfer revoked.");
  },
};

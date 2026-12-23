import { extractTenantSubdomain, isStaffUserRole, OWNER_HANDOFF_STATUS } from "@outfiqe/utils";
import { isFuture } from "date-fns/isFuture";

import { UserRole } from "#generated/prisma/enums.js";
import type { SubscriptionRecord } from "#modules/crm-billing/crm-billing.types.js";
import { isWithinPaidPeriod } from "#modules/crm-billing/crm-billing.utils.js";

import {
  BRAND_WORKSPACE_FREE_SEAT_LIMIT,
  BRAND_WORKSPACE_SELECTABLE_PERMISSION_KEYS,
  SELECTABLE_ROLE_PERMISSION_KEYS,
  WORKSPACE_OWNER_SEAT_COUNT,
} from "./crm-access.constants.js";
import type {
  ActingPermissionGrant,
  LatestOwnershipTransferState,
  MembershipJoinRow,
  MembershipSummary,
  MembershipWithRole,
  MyWorkspaceJoinRow,
  MyWorkspaceSummary,
  OrganizationInviteRecord,
  OrganizationInviteStatus,
  OrganizationInviteSummary,
  OrganizationRecord,
  OrganizationWithViewerContext,
  OwnerHandoff,
  OwnershipTransferJoinRow,
  PendingOwnershipTransferSummary,
} from "./crm-access.types.js";

export const resolveSeatLimit = (
  {
    linkedBrandId,
    trialEndsAt,
    trialStaffSeats,
  }: Pick<OrganizationRecord, "linkedBrandId" | "trialEndsAt" | "trialStaffSeats">,
  subscription: Pick<SubscriptionRecord, "seats" | "status" | "currentPeriodEnd"> | null,
): number | null => {
  if (!linkedBrandId) return subscription?.seats ?? null;
  if (subscription && isWithinPaidPeriod(subscription)) return subscription.seats;

  const isTrialRunning = trialEndsAt !== null && isFuture(trialEndsAt);
  if (isTrialRunning && trialStaffSeats !== null) {
    return WORKSPACE_OWNER_SEAT_COUNT + trialStaffSeats;
  }
  return BRAND_WORKSPACE_FREE_SEAT_LIMIT;
};

export const isAwaitingBrandOwner = ({
  linkedBrandId,
  headUserRole,
}: {
  linkedBrandId: string | null;
  headUserRole: UserRole | null;
}): boolean => linkedBrandId !== null && headUserRole === UserRole.ADMIN;

export const toOrganizationWithViewerContext = (
  organization: OrganizationRecord,
  viewerMembership: MembershipWithRole,
  pendingOwnershipTransfer: PendingOwnershipTransferSummary | null,
  advancedFeaturesEnabled: boolean,
  features: Record<string, boolean>,
  activeImpersonation: { byName: string | null; since: Date; targetUserName: string | null } | null,
  viewerIsImpersonating: boolean,
  awaitingBrandOwner: boolean,
): OrganizationWithViewerContext => ({
  ...organization,
  viewerIsSuperAdmin: organization.superAdminMembershipId === viewerMembership.id,
  viewerRoleName: viewerMembership.role.name,
  viewerPermissionKeys: viewerMembership.role.permissionKeys,
  pendingOwnershipTransfer,
  advancedFeaturesEnabled,
  features,
  activeImpersonation,
  viewerIsImpersonating,
  isAwaitingBrandOwner: awaitingBrandOwner,
});

export const toPendingOwnershipTransferSummary = (
  request: OwnershipTransferJoinRow,
): PendingOwnershipTransferSummary => ({
  id: request.id,
  toMembershipId: request.toMembershipId,
  toUserId: request.toMembership.userId,
  toUserName: request.toMembership.user.name,
  fromUserName: request.fromMembership.user.name,
  removeSenderMembershipOnAccept: request.removeSenderMembershipOnAccept,
  expiresAt: request.expiresAt,
});

export const toMyWorkspaceSummary = ({
  organization: { id, name, subdomain, linkedBrandId },
}: MyWorkspaceJoinRow): MyWorkspaceSummary => ({
  id,
  name,
  subdomain,
  isBrandWorkspace: linkedBrandId !== null,
});

export const toMembershipSummary = (
  membership: MembershipJoinRow,
  superAdminMembershipId: string | null,
): MembershipSummary => ({
  id: membership.id,
  userId: membership.userId,
  userName: membership.user.name,
  userEmail: membership.user.email,
  roleId: membership.roleId,
  roleName: membership.role.name,
  status: membership.status,
  isSuperAdmin: superAdminMembershipId === membership.id,
  createdAt: membership.createdAt,
});

const toInviteStatus = (invite: OrganizationInviteRecord): OrganizationInviteStatus => {
  if (invite.acceptedAt) return "ACCEPTED";
  if (invite.revokedAt) return "REVOKED";
  if (invite.expiresAt.getTime() <= Date.now()) return "EXPIRED";
  return "PENDING";
};

export const toInviteSummary = (
  invite: OrganizationInviteRecord & { roleName: string },
): OrganizationInviteSummary => ({
  id: invite.id,
  email: invite.email,
  roleId: invite.roleId,
  roleName: invite.roleName,
  status: toInviteStatus(invite),
  createdAt: invite.createdAt,
  expiresAt: invite.expiresAt,
});

const joinUrlPath = (basePath: string, path: string): string =>
  `${basePath.replace(/\/$/, "")}${path}`;

export const buildOrganizationAdminUrl = (
  organization: Pick<OrganizationRecord, "subdomain" | "isPlatformOrg">,
  path: string,
  adminUrl: string,
  tenantBaseDomain: string,
): string => {
  if (organization.isPlatformOrg) return joinUrlPath(adminUrl, path);

  const { protocol, port, pathname } = new URL(adminUrl);
  const tenantPort = port ? `:${port}` : "";
  return joinUrlPath(
    `${protocol}//${organization.subdomain}.${tenantBaseDomain}${tenantPort}${pathname}`,
    path,
  );
};

const selectableRolePermissionKeys = new Set(SELECTABLE_ROLE_PERMISSION_KEYS);
const brandWorkspaceSelectablePermissionKeys = new Set(BRAND_WORKSPACE_SELECTABLE_PERMISSION_KEYS);

export const findUnselectablePermissionKeys = (
  permissionKeys: string[],
  { linkedBrandId }: Pick<OrganizationRecord, "linkedBrandId">,
): string[] => {
  const selectableKeys = linkedBrandId
    ? brandWorkspaceSelectablePermissionKeys
    : selectableRolePermissionKeys;
  return permissionKeys.filter((key) => !selectableKeys.has(key));
};

export const canAccountRoleJoinByInvite = (
  { linkedBrandId }: Pick<OrganizationRecord, "linkedBrandId">,
  accountRole: UserRole,
): boolean => (linkedBrandId ? accountRole === UserRole.CUSTOMER : isStaffUserRole(accountRole));

export const canDeleteRole = (role: { isBuiltIn: boolean }, memberCount: number): boolean =>
  !role.isBuiltIn && memberCount === 0;

export const toActingPermissionGrant = (
  organization: Pick<OrganizationRecord, "superAdminMembershipId">,
  actingMembership: MembershipWithRole,
): ActingPermissionGrant => ({
  isSuperAdmin: organization.superAdminMembershipId === actingMembership.id,
  permissionKeys: actingMembership.role.permissionKeys,
});

export const extractSubdomain = extractTenantSubdomain;

export const resolveTenantHostname = (
  forwardedHostHeader: string | undefined,
  requestHostname: string,
): string => {
  const forwardedHost = forwardedHostHeader?.split(",")[0]?.trim();
  return forwardedHost || requestHostname;
};

export const deriveOwnerHandoff = ({
  linkedBrandId,
  headUserRole,
  latestTransfer,
  now,
}: {
  linkedBrandId: string | null;
  headUserRole: UserRole | null;
  latestTransfer: LatestOwnershipTransferState | null;
  now: Date;
}): OwnerHandoff | null => {
  if (!isAwaitingBrandOwner({ linkedBrandId, headUserRole })) return null;
  if (!latestTransfer) {
    return { status: OWNER_HANDOFF_STATUS.NO_OWNER_INVITED, expiresAt: null, ownerName: null };
  }

  const { acceptedAt, declinedAt, revokedAt, expiresAt, recipientName } = latestTransfer;
  const isLive = !acceptedAt && !declinedAt && !revokedAt && expiresAt.getTime() > now.getTime();
  if (!isLive) {
    return {
      status: OWNER_HANDOFF_STATUS.HANDOFF_EXPIRED,
      expiresAt: null,
      ownerName: recipientName,
    };
  }
  return { status: OWNER_HANDOFF_STATUS.AWAITING_OWNER, expiresAt, ownerName: recipientName };
};

import type { OwnerHandoffStatus } from "@outfiqe/utils";

import type { MembershipStatus } from "#generated/prisma/enums.js";

export type OrganizationRecord = {
  id: string;
  name: string;
  subdomain: string;
  isPlatformOrg: boolean;
  plan: string;
  trialEndsAt: Date | null;
  trialStaffSeats: number | null;
  trialGrantedAt: Date | null;
  trialEndedEarlyAt: Date | null;
  superAdminMembershipId: string | null;
  linkedBrandId: string | null;
  createdAt: Date;
  updatedAt: Date;
};

export type OrganizationWithBrandName = OrganizationRecord & {
  linkedBrandName: string | null;
};

export type OwnerHandoff = {
  status: OwnerHandoffStatus;
  expiresAt: Date | null;
  ownerName: string | null;
};

export type LatestOwnershipTransferState = {
  acceptedAt: Date | null;
  declinedAt: Date | null;
  revokedAt: Date | null;
  expiresAt: Date;
  recipientName: string;
};

export type OrganizationListItem = OrganizationWithBrandName & {
  ownerHandoff: OwnerHandoff | null;
  memberCount: number;
  ownerName: string | null;
  subscriptionStatus: string | null;
  lastCrmActivityAt: Date | null;
  linkedBrandName: string | null;
};

export type OrganizationListPage = {
  organizations: OrganizationListItem[];
  nextCursor: string | null;
};

export type RoleRecord = {
  id: string;
  organizationId: string;
  name: string;
  isBuiltIn: boolean;
  createdAt: Date;
  updatedAt: Date;
};

export type RoleWithPermissions = RoleRecord & {
  permissionKeys: string[];
};

export type PermissionRecord = {
  key: string;
  label: string;
  group: string;
};

export type MembershipRecord = {
  id: string;
  userId: string;
  organizationId: string;
  roleId: string;
  status: MembershipStatus;
  isPlatformSuperAdmin: boolean;
  createdAt: Date;
  updatedAt: Date;
};

export type MembershipWithRole = MembershipRecord & {
  role: RoleWithPermissions;
};

export type PendingOwnershipTransferSummary = {
  id: string;
  toMembershipId: string;
  toUserId: string;
  toUserName: string;
  fromUserName: string;
  removeSenderMembershipOnAccept: boolean;
  expiresAt: Date;
};

export type OrganizationWithViewerContext = OrganizationRecord & {
  viewerIsSuperAdmin: boolean;
  viewerRoleName: string;
  isAwaitingBrandOwner: boolean;
  viewerPermissionKeys: string[];
  pendingOwnershipTransfer: PendingOwnershipTransferSummary | null;
  advancedFeaturesEnabled: boolean;
  features: Record<string, boolean>;
  activeImpersonation: { byName: string | null; since: Date; targetUserName: string | null } | null;
  viewerIsImpersonating: boolean;
};

export type MembershipSummary = {
  id: string;
  userId: string;
  userName: string;
  userEmail: string;
  roleId: string;
  roleName: string;
  status: MembershipStatus;
  isSuperAdmin: boolean;
  createdAt: Date;
};

export type MembershipJoinRow = {
  id: string;
  userId: string;
  roleId: string;
  status: MembershipStatus;
  createdAt: Date;
  user: { name: string; email: string };
  role: { name: string };
};

export type MyWorkspaceJoinRow = {
  organization: { id: string; name: string; subdomain: string; linkedBrandId: string | null };
};

export type MyWorkspaceSummary = {
  id: string;
  name: string;
  subdomain: string;
  isBrandWorkspace: boolean;
};

export type OrganizationInviteStatus = "PENDING" | "ACCEPTED" | "REVOKED" | "EXPIRED";

export type OrganizationInviteRecord = {
  id: string;
  organizationId: string;
  email: string;
  roleId: string;
  tokenHash: string;
  expiresAt: Date;
  acceptedAt: Date | null;
  revokedAt: Date | null;
  invitedById: string;
  createdAt: Date;
};

export type CrmInviteRegistrationInfo = {
  email: string;
  organizationName: string;
  roleName: string;
  requiresRegistration: boolean;
};

export type OrganizationInviteSummary = {
  id: string;
  email: string;
  roleId: string;
  roleName: string;
  status: OrganizationInviteStatus;
  createdAt: Date;
  expiresAt: Date;
};

export type CreateOrganizationInviteInput = {
  organizationId: string;
  email: string;
  roleId: string;
  tokenHash: string;
  expiresAt: Date;
  invitedById: string;
};

export type OwnershipTransferRequestRecord = {
  id: string;
  organizationId: string;
  fromMembershipId: string;
  toMembershipId: string;
  removeSenderMembershipOnAccept: boolean;
  expiresAt: Date;
  acceptedAt: Date | null;
  declinedAt: Date | null;
  revokedAt: Date | null;
  createdAt: Date;
};

export type CreateOwnershipTransferRequestInput = {
  organizationId: string;
  fromMembershipId: string;
  toMembershipId: string;
  removeSenderMembershipOnAccept: boolean;
  expiresAt: Date;
};

export type OwnershipTransferJoinRow = OwnershipTransferRequestRecord & {
  toMembership: { userId: string; user: { name: string } };
  fromMembership: { user: { name: string } };
};

export type LinkedOrganizationRef = { id: string; name: string };

export type OrganizationCreationSuggestion = {
  brandId: string;
  brandName: string;
  ownerUserId: string;
  ownerName: string;
  suggestedSubdomain: string;
  ownerExistingOrganizations: LinkedOrganizationRef[];
  existingOrganizationForBrand: LinkedOrganizationRef | null;
};

export type SeatUsage = {
  used: number;
  limit: number | null;
};

export type CreateOrganizationInput = {
  name: string;
  subdomain: string;
  creatingUserId: string;
  targetOwnerUserId?: string;
  linkedBrandId?: string;
};

export type CreateOrganizationParams = {
  name: string;
  subdomain: string;
  superAdminUserId: string;
  linkedBrandId?: string | null;
  startsTrial?: boolean;
};

export type GrantWorkspaceTrialInput = {
  endsAt: Date;
  staffSeats: number;
  grantedById: string;
  grantedAt: Date;
};

export type TrimmedWorkspaceSeats = {
  pausedMembers: { id: string; name: string }[];
  revokedInviteCount: number;
};

export type CreateRoleInput = {
  organizationId: string;
  name: string;
  isBuiltIn?: boolean;
  permissionKeys: string[];
};

export type UpdateRoleInput = {
  name?: string;
  permissionKeys?: string[];
};

export type UpdateOrganizationInput = {
  name: string;
};

export type UpdateMembershipInput = {
  roleId?: string;
  status?: MembershipStatus;
};

export type ActingPermissionGrant = {
  isSuperAdmin: boolean;
  permissionKeys: string[];
};

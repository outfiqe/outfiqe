import type { CreatorStatus, UserRole } from "#generated/prisma/enums.js";
import type { AccountCreationAcceptance } from "#modules/policies/policy.types.js";

export interface RefreshTokenRecord {
  id: string;
  tokenHash: string;
  userId: string;
  familyId: string;
  expiresAt: Date;
  createdAt: Date;
  revokedAt: Date | null;
  replacedByTokenHash: string | null;
}

export interface BrandInviteRecord {
  id: string;
  brandId: string;
  brand: { name: string; avatarUrl: string | null };
  email: string;
  tokenHash: string;
  expiresAt: Date;
  acceptedAt: Date | null;
  createdAt: Date;
}

export type BrandInviteInfo = {
  email: string;
  brandName: string;
};

export type RegisterInput = {
  name: string;
  email: string;
  phone: string;
  password: string;
  captchaToken?: string;
  remoteIp?: string;
  acceptance: AccountCreationAcceptance;
};

export type RegisterBrandInput = {
  inviteToken: string;
  acceptance: AccountCreationAcceptance;
  name: string;
  phone: string;
  password: string;
};

export type AdminInviteInfo = {
  email: string;
  name: string;
};

export type RegisterAdminInput = {
  inviteToken: string;
  acceptance: AccountCreationAcceptance;
  phone: string;
  password: string;
};

export type RiderInviteInfo = {
  email: string;
  name: string;
  hubName: string;
};

export type RegisterRiderInput = {
  inviteToken: string;
  acceptance: AccountCreationAcceptance;
  phone: string;
  password: string;
};

export type CrmInviteInfo = {
  email: string;
  organizationName: string;
  roleName: string;
  requiresRegistration: boolean;
};

export type RegisterCrmInviteInput = {
  inviteToken: string;
  acceptance: AccountCreationAcceptance;
  name: string;
  phone: string;
  password: string;
};

export type IssuedTokens = {
  accessToken: string;
  refreshToken: string;
  refreshTokenTtlSeconds: number;
};

export type PlatformNavAccessFields = {
  hasPlatformAccess: boolean;
  isCoFounder: boolean;
  hiddenPlatformNavKeys: string[];
  platformPermissionKeys: string[];
  crmHomeSubdomain: string | null;
};

export type AuthUser = {
  id: string;
  name: string;
  handle: string;
  email: string;
  phone: string | null;
  avatarUrl: string | null;
  role: UserRole;
  isCreator: boolean;
  creatorStatus: CreatorStatus;
  postingRestrictedUntil: Date | null;
  hasPassword: boolean;
  hasCrmAccess: boolean;
  accountSetupRequired: boolean;
} & PlatformNavAccessFields;

export type BrandAuthUser = {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  avatarUrl: string | null;
  role: UserRole;
  brandId: string;
  hasCrmAccess: boolean;
} & PlatformNavAccessFields;

export type AuthSession = IssuedTokens & { user: AuthUser };
export type BrandAuthSession = IssuedTokens & { user: BrandAuthUser };
export type CrmInviteAuthSession = AuthSession & {
  crmMembership: { id: string; organizationId: string };
};

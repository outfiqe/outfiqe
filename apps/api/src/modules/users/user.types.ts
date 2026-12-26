import type { AccountStatus, CreatorStatus, UserRole } from "#generated/prisma/enums.js";

export interface UserRecord {
  id: string;
  email: string;
  name: string;
  handle: string;
  phone: string | null;
  avatarUrl: string | null;
  avatarImageAssetId: string | null;
  passwordHash: string | null;
  role: UserRole;
  isCreator: boolean;
  creatorStatus: CreatorStatus;
  creatorApprovedAt: Date | null;
  heightCm: number | null;
  showHeight: boolean;
  emailVerified: boolean;
  followerCount: number;
  followingCount: number;
  tagCounterfeitFlagCount: number;
  contentFlagCount: number;
  hideFromLeaderboards: boolean;
  handleChangedAt: Date | null;
  lastSeenAt: Date | null;
  accountStatus: AccountStatus;
  suspendedAt: Date | null;
  suspendedBy: string | null;
  suspensionReason: string | null;
  suspensionExpiresAt: Date | null;
  postingRestrictedUntil: Date | null;
  museEligibilityNotifiedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface CreateUserInput {
  email: string;
  name: string;
  phone: string;
  password: string;
  role?: UserRole;
  emailVerified?: boolean;
}

export type UpdateUserProfileInput = Partial<
  Pick<
    UserRecord,
    | "name"
    | "handle"
    | "phone"
    | "avatarUrl"
    | "avatarImageAssetId"
    | "heightCm"
    | "showHeight"
    | "hideFromLeaderboards"
    | "handleChangedAt"
  >
>;

export interface PublicUser {
  id: string;
  email: string;
  name: string;
  handle: string;
  avatarUrl: string | null;
  role: UserRole;
  isCreator: boolean;
  creatorStatus: CreatorStatus;
  emailVerified: boolean;
  accountStatus: AccountStatus;
  suspendedAt: string | null;
  suspendedBy: string | null;
  suspensionReason: string | null;
  suspensionExpiresAt: string | null;
  postingRestrictedUntil: string | null;
  createdAt: string;
}

export interface UserSearchResult {
  id: string;
  name: string;
  handle: string;
  avatarUrl: string | null;
}

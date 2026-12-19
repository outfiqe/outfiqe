import type { ResponsiveImage } from "@outfiqe/types";

import type {
  AccountStatus,
  BrandMemberTagAccess,
  BrandRole,
  BrandTagReviewPolicy,
} from "#generated/prisma/enums.js";
import type { ImageAssetForResponsiveImage } from "#lib/responsive-image.utils.js";
import type { SeatUsage } from "#modules/crm-access/crm-access.types.js";

export type BrandRecord = {
  id: string;
  name: string;
  contactName: string;
  email: string;
  phone: string;
  instagram: string;
  avatarUrl: string | null;
  avatarImageAssetId: string | null;
  bannerUrl: string | null;
  bannerImageAssetId: string | null;
  madeInNepal: boolean;
  applicationId: string | null;
  followerCount: number;
  rating: number | null;
  tagReviewPolicy: BrandTagReviewPolicy;
  autoApproveVerifiedBuyers: boolean;
  memberTagAccess: BrandMemberTagAccess;
  accountStatus: AccountStatus;
  suspendedAt: Date | null;
  suspendedBy: string | null;
  suspensionReason: string | null;
  suspensionExpiresAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
};

export type BrandWithImageAssets = BrandRecord & {
  bannerImageAsset: ImageAssetForResponsiveImage | null;
  avatarImageAsset: ImageAssetForResponsiveImage | null;
};

export type BrandWorkspaceAccess = {
  brandId: string;
  isActiveMember: boolean;
  permissionKeys: string[];
};

export type WorkspaceBrandSummary = {
  id: string;
  name: string;
  contactName: string;
  avatarUrl: string | null;
  bannerUrl: string | null;
};

export type BrandProfile = {
  brand: BrandRecord;
  membershipRole: BrandRole;
};

export type UpdateBrandInput = Partial<
  Pick<
    BrandRecord,
    | "contactName"
    | "phone"
    | "instagram"
    | "avatarUrl"
    | "bannerUrl"
    | "tagReviewPolicy"
    | "autoApproveVerifiedBuyers"
    | "memberTagAccess"
  > & {
    bannerImageAssetId: string | null;
    avatarImageAssetId: string | null;
  }
>;

export type BrandWithProductCount = BrandWithImageAssets & { productCount: number };

export type PublicBrandProfile = {
  id: string;
  name: string;
  avatarUrl: string | null;
  avatarImage: ResponsiveImage | null;
  bannerUrl: string | null;
  bannerImage: ResponsiveImage | null;
  madeInNepal: boolean;
  rating: number | null;
  productCount: number;
  followerCount: number;
  isFollowing: boolean;
  contactUserId: string | null;
};

export type PublicBrandPage = {
  brands: PublicBrandProfile[];
  nextCursor: string | null;
  total: number;
};

export type BrandWorkspace = {
  id: string;
  name: string;
  subdomain: string;
  seats: SeatUsage;
  advancedFeaturesEnabled: boolean;
};

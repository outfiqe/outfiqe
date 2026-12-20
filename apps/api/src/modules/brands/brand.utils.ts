import { toResponsiveImage } from "#lib/responsive-image.utils.js";
import type { TrackedValue } from "#modules/brand-activity/brand-activity.types.js";

import type { BRAND_PROFILE_ACTIVITY_FIELDS } from "./brand.constants.js";
import type {
  BrandRecord,
  BrandWithImageAssets,
  PublicBrandProfile,
  WorkspaceBrandSummary,
} from "./brand.types.js";

export const toPublicBrandProfile = (
  brand: BrandWithImageAssets,
  productCount: number,
  isFollowing: boolean,
  contactUserId: string | null = null,
): PublicBrandProfile => ({
  id: brand.id,
  name: brand.name,
  avatarUrl: brand.avatarUrl,
  avatarImage: brand.avatarUrl ? toResponsiveImage(brand.avatarUrl, brand.avatarImageAsset) : null,
  bannerUrl: brand.bannerUrl,
  bannerImage: brand.bannerUrl ? toResponsiveImage(brand.bannerUrl, brand.bannerImageAsset) : null,
  madeInNepal: brand.madeInNepal,
  rating: brand.rating,
  productCount,
  followerCount: brand.followerCount,
  isFollowing,
  contactUserId,
});

export const toWorkspaceBrandSummary = ({
  id,
  name,
  contactName,
  avatarUrl,
  bannerUrl,
}: BrandRecord): WorkspaceBrandSummary => ({ id, name, contactName, avatarUrl, bannerUrl });

export const toBrandProfileActivityState = (
  brand: BrandRecord,
): Record<(typeof BRAND_PROFILE_ACTIVITY_FIELDS)[number], TrackedValue> => ({
  contactName: brand.contactName,
  phone: brand.phone,
  instagram: brand.instagram,
  avatarUrl: brand.avatarUrl,
  bannerUrl: brand.bannerUrl,
  tagReviewPolicy: brand.tagReviewPolicy,
  autoApproveVerifiedBuyers: brand.autoApproveVerifiedBuyers,
  memberTagAccess: brand.memberTagAccess,
});

import type { BrandPermission } from "#constants/enums/brand-permission.enum.js";
import { HTTP_STATUS } from "#constants/http.constants.js";
import { AccountStatus, BrandRole } from "#generated/prisma/enums.js";
import { AppError } from "#middlewares/error-handler.js";
import { brandErrors } from "#modules/brands/brand.errors.js";
import { brandRepository } from "#modules/brands/brand.repository.js";

const resolveActiveBrandMembership = async (userId: string) => {
  const profile = await brandRepository.findByMemberUserId(userId);
  if (!profile) {
    throw new AppError(
      "BRAND_NOT_FOUND",
      "No brand is linked to this account.",
      HTTP_STATUS.NOT_FOUND,
    );
  }
  if (profile.brand.accountStatus !== AccountStatus.ACTIVE) {
    throw new AppError(
      "BRAND_SUSPENDED",
      "This brand's account is suspended and can't be acted on right now.",
      HTTP_STATUS.FORBIDDEN,
    );
  }
  return profile;
};

export const requireBrandOwnership = async (userId: string): Promise<string> => {
  const { brand, membershipRole } = await resolveActiveBrandMembership(userId);
  if (membershipRole !== BrandRole.OWNER) throw brandErrors.permissionDenied();
  return brand.id;
};

const PERMISSIONS_GRANTED_TO_STAFF: ReadonlySet<BrandPermission> = new Set();

const isPermissionGranted = (membershipRole: BrandRole, permission: BrandPermission): boolean =>
  membershipRole === BrandRole.OWNER || PERMISSIONS_GRANTED_TO_STAFF.has(permission);

export const requireBrandAccess = async (
  userId: string,
  permission: BrandPermission,
): Promise<string> => {
  const { brand, membershipRole } = await resolveActiveBrandMembership(userId);
  if (!isPermissionGranted(membershipRole, permission)) throw brandErrors.permissionDenied();
  return brand.id;
};

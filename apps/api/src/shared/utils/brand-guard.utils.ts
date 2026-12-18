import type { BrandPermission } from "#constants/enums/brand-permission.enum.js";
import { HTTP_STATUS } from "#constants/http.constants.js";
import { AccountStatus, BrandRole } from "#generated/prisma/enums.js";
import { AppError } from "#middlewares/error-handler.js";
import {
  OWNER_ONLY_ATTEMPT,
  SELF_DEALING_ATTEMPT,
} from "#modules/brand-activity/brand-activity.constants.js";
import { brandActivityRecorder } from "#modules/brand-activity/brand-activity.recorder.js";
import type {
  BrandActor,
  BrandWorkspaceContext,
} from "#modules/brand-activity/brand-activity.types.js";
import { brandErrors } from "#modules/brands/brand.errors.js";
import { brandRepository } from "#modules/brands/brand.repository.js";

type ResolvedBrandAccess = {
  brandId: string;
  isActiveMember: boolean;
  isOwner: boolean;
  grantsPermission: (permission: BrandPermission) => boolean;
};

const PERMISSIONS_GRANTED_TO_STAFF: ReadonlySet<BrandPermission> = new Set();

const assertBrandActive = (accountStatus: AccountStatus | null): void => {
  if (accountStatus !== AccountStatus.ACTIVE) {
    throw new AppError(
      "BRAND_SUSPENDED",
      "This brand's account is suspended and can't be acted on right now.",
      HTTP_STATUS.FORBIDDEN,
    );
  }
};

const resolveMainSiteAccess = async (userId: string): Promise<ResolvedBrandAccess> => {
  const profile = await brandRepository.findByMemberUserId(userId);
  if (!profile) {
    throw new AppError(
      "BRAND_NOT_FOUND",
      "No brand is linked to this account.",
      HTTP_STATUS.NOT_FOUND,
    );
  }
  assertBrandActive(profile.brand.accountStatus);

  return {
    brandId: profile.brand.id,
    isActiveMember: true,
    isOwner: profile.membershipRole === BrandRole.OWNER,
    grantsPermission: (permission) => PERMISSIONS_GRANTED_TO_STAFF.has(permission),
  };
};

const resolveWorkspaceAccess = async (
  userId: string,
  { organizationId }: BrandWorkspaceContext,
): Promise<ResolvedBrandAccess> => {
  const access = await brandRepository.findWorkspaceAccess(userId, organizationId);
  if (!access) throw brandErrors.permissionDenied();

  const { brandId, isActiveMember, permissionKeys } = access;
  assertBrandActive(await brandRepository.findAccountStatus(brandId));
  if (!isActiveMember) {
    return { brandId, isActiveMember: false, isOwner: false, grantsPermission: () => false };
  }

  return {
    brandId,
    isActiveMember: true,
    isOwner: (await brandRepository.findOwnerUserId(brandId)) === userId,
    grantsPermission: (permission) => permissionKeys.includes(permission),
  };
};

const resolveBrandAccess = ({ userId, workspace }: BrandActor): Promise<ResolvedBrandAccess> =>
  workspace ? resolveWorkspaceAccess(userId, workspace) : resolveMainSiteAccess(userId);

export const requireBrandMembership = async (actor: BrandActor): Promise<string> => {
  const { brandId, isActiveMember } = await resolveBrandAccess(actor);
  if (!isActiveMember) throw brandErrors.permissionDenied();
  return brandId;
};

export const requireBrandOwnership = async (actor: BrandActor): Promise<string> => {
  const { brandId, isOwner } = await resolveBrandAccess(actor);
  if (!isOwner) {
    await brandActivityRecorder.recordDeniedAccess({
      brandId,
      userId: actor.userId,
      attemptedPermission: OWNER_ONLY_ATTEMPT,
    });
    throw brandErrors.permissionDenied();
  }
  return brandId;
};

export const requireBrandAccess = async (
  actor: BrandActor,
  permission: BrandPermission,
): Promise<string> => {
  const { brandId, isOwner, grantsPermission } = await resolveBrandAccess(actor);
  if (!isOwner && !grantsPermission(permission)) {
    await brandActivityRecorder.recordDeniedAccess({
      brandId,
      userId: actor.userId,
      attemptedPermission: permission,
    });
    throw brandErrors.permissionDenied();
  }
  return brandId;
};

export const hasBrandPermission = async (
  actor: BrandActor,
  permission: BrandPermission,
): Promise<boolean> => {
  const { isActiveMember, isOwner, grantsPermission } = await resolveBrandAccess(actor);
  return isActiveMember && (isOwner || grantsPermission(permission));
};

export const refuseSelfDealing = async (actor: BrandActor, brandId: string): Promise<never> => {
  await brandActivityRecorder.recordDeniedAccess({
    brandId,
    userId: actor.userId,
    attemptedPermission: SELF_DEALING_ATTEMPT,
  });
  throw brandErrors.selfDealing();
};

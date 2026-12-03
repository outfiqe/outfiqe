import { CreatorStatus, MuseApplicationStatus, UserRole } from "#generated/prisma/enums.js";

import {
  ACTIVE_MUSE_APPLICATION_STATUSES,
  MUSE_APPLY_BLOCK_REASON,
} from "./muse-application.constants.js";
import type {
  MuseApplicationWithImages,
  MuseApplyBlockReason,
  PublicMuseApplication,
} from "./muse-application.types.js";

type ApplicantAccount = {
  role: UserRole;
  isCreator: boolean;
  creatorStatus: CreatorStatus;
};

type LatestApplicationSummary = {
  status: MuseApplicationStatus;
  reapplyAllowedAt: Date | null;
};

export const isActiveMuseApplicationStatus = (status: MuseApplicationStatus): boolean =>
  ACTIVE_MUSE_APPLICATION_STATUSES.includes(status);

export const resolveApplyBlock = (
  applicant: ApplicantAccount,
  latestApplication: LatestApplicationSummary | null,
  now: Date,
): MuseApplyBlockReason | null => {
  if (applicant.role !== UserRole.CUSTOMER) return MUSE_APPLY_BLOCK_REASON.STAFF_OR_BRAND_ACCOUNT;
  if (applicant.isCreator || applicant.creatorStatus === CreatorStatus.APPROVED) {
    return MUSE_APPLY_BLOCK_REASON.ALREADY_A_MUSE;
  }
  if (!latestApplication) return null;
  if (isActiveMuseApplicationStatus(latestApplication.status)) {
    return MUSE_APPLY_BLOCK_REASON.ACTIVE_APPLICATION;
  }
  const { status, reapplyAllowedAt } = latestApplication;
  const isInCooldown =
    status === MuseApplicationStatus.REJECTED &&
    reapplyAllowedAt !== null &&
    reapplyAllowedAt > now;
  return isInCooldown ? MUSE_APPLY_BLOCK_REASON.REAPPLY_COOLDOWN : null;
};

export const emptyToNull = (text: string | undefined): string | null =>
  text === undefined || text === "" ? null : text;

export const toPublicMuseApplication = (
  application: MuseApplicationWithImages,
): PublicMuseApplication => ({
  id: application.id,
  method: application.method,
  status: application.status,
  socialPlatform: application.socialPlatform,
  socialHandle: application.socialHandle,
  socialProfileUrl: application.socialProfileUrl,
  introduction: application.introduction,
  whyMuse: application.whyMuse,
  styleInterests: application.styleInterests,
  contentExperience: application.contentExperience,
  preferredChannel: application.preferredChannel,
  termsVersion: application.termsVersion,
  marketingOptIn: application.marketingOptIn,
  submittedAt: application.submittedAt,
  decidedAt: application.decidedAt,
  decisionReason: application.decisionReason,
  moreInfoRequest: application.moreInfoRequest,
  reapplyAllowedAt: application.reapplyAllowedAt,
  images: application.images.map(({ id, url, sortOrder }) => ({ id, url, sortOrder })),
});

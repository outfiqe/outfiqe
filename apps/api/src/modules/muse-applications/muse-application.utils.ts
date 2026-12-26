import { PLATFORM_DEFAULT_COUNTRY_SETTINGS } from "#constants/country.constants.js";
import { CreatorStatus, MuseApplicationStatus, UserRole } from "#generated/prisma/enums.js";

import {
  ACTIVE_MUSE_APPLICATION_STATUSES,
  MUSE_APPLY_BLOCK_REASON,
  TERMINAL_MUSE_APPLICATION_STATUSES,
} from "./muse-application.constants.js";
import type {
  MuseApplicationReviewDetail,
  MuseApplicationReviewDetailRecord,
  MuseApplicationReviewRow,
  MuseApplicationReviewRowRecord,
  MuseApplicationWithImages,
  MuseApplyBlockReason,
  PreviousApplicationSummary,
  PublicMuseApplication,
  ReusedPhotoMatch,
  ReusedPhotoRow,
} from "./muse-application.types.js";
import { readEligibilitySnapshot } from "./muse-eligibility.utils.js";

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

export const isTerminalMuseApplicationStatus = (status: MuseApplicationStatus): boolean =>
  TERMINAL_MUSE_APPLICATION_STATUSES.includes(status);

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

export const formatReapplyDateLabel = (reapplyAllowedAt: Date): string =>
  new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: PLATFORM_DEFAULT_COUNTRY_SETTINGS.timeZone,
  }).format(reapplyAllowedAt);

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

export const toReviewRow = (
  application: MuseApplicationReviewRowRecord,
  hasReusedPhotos: boolean,
): MuseApplicationReviewRow => {
  const { id, status, method, submittedAt, socialPlatform, socialHandle, user, _count } =
    application;
  return {
    id,
    status,
    method,
    submittedAt,
    applicant: user,
    socialPlatform,
    socialHandle,
    photoCount: _count.images,
    hasReusedPhotos,
  };
};

export const groupReusedPhotoMatches = (rows: ReusedPhotoRow[]): ReusedPhotoMatch[] => {
  const matchesByImageId = new Map<string, ReusedPhotoMatch>();
  for (const row of rows) {
    const match = matchesByImageId.get(row.image_id) ?? {
      imageId: row.image_id,
      otherApplications: [],
    };
    match.otherApplications.push({
      id: row.other_application_id,
      applicantName: row.other_applicant_name,
      status: row.other_status,
    });
    matchesByImageId.set(row.image_id, match);
  }
  return [...matchesByImageId.values()];
};

export const toReviewDetail = (
  application: MuseApplicationReviewDetailRecord,
  previousApplications: PreviousApplicationSummary[],
  reusedPhotos: ReusedPhotoMatch[],
): MuseApplicationReviewDetail => {
  const { user, socialPlatform, socialHandle, socialProfileUrl } = application;
  return {
    id: application.id,
    status: application.status,
    method: application.method,
    applicant: user,
    introduction: application.introduction,
    whyMuse: application.whyMuse,
    styleInterests: application.styleInterests,
    contentExperience: application.contentExperience,
    preferredChannel: application.preferredChannel,
    socialProfile:
      socialPlatform && socialHandle && socialProfileUrl
        ? { platform: socialPlatform, handle: socialHandle, profileUrl: socialProfileUrl }
        : null,
    images: application.images.map(({ id, url, sortOrder }) => ({ id, url, sortOrder })),
    consents: {
      termsVersion: application.termsVersion,
      termsAcceptedAt: application.termsAcceptedAt,
      consentAccuracyAt: application.consentAccuracyAt,
      consentContentRightsAt: application.consentContentRightsAt,
      consentReviewProcessingAt: application.consentReviewProcessingAt,
      marketingOptIn: application.marketingOptIn,
      marketingOptInAt: application.marketingOptInAt,
    },
    submittedAt: application.submittedAt,
    decidedAt: application.decidedAt,
    decidedBy: application.decidedBy,
    decisionReason: application.decisionReason,
    moreInfoRequest: application.moreInfoRequest,
    reapplyAllowedAt: application.reapplyAllowedAt,
    events: application.events.map(({ id, fromStatus, toStatus, note, createdAt, actor }) => ({
      id,
      fromStatus,
      toStatus,
      note,
      createdAt,
      actor,
    })),
    notes: application.notes,
    previousApplications,
    reusedPhotos,
    eligibilitySnapshot: readEligibilitySnapshot(application.id, application.eligibilitySnapshot),
  };
};

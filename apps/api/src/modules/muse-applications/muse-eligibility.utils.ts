import { differenceInDays } from "date-fns/differenceInDays";

import { CreatorStatus, UserRole } from "#generated/prisma/enums.js";
import logger from "#lib/winston.utils.js";

import {
  type MuseEligibility,
  type MuseEligibilityMetrics,
  type MuseEligibilitySnapshot,
  museEligibilitySnapshotSchema,
} from "./muse-eligibility.schemas.js";

export type MuseEligibilityThresholds = {
  minFollowers: number;
  minQualifiedViews: number;
  qualifiedViewsWindowDays: number;
  minAccountAgeDays: number;
  minActiveWeeks: number;
  activeWeeksWindow: number;
  cleanRecordDays: number;
};

export type MuseEligibilityApplicant = {
  role: UserRole;
  isCreator: boolean;
  creatorStatus: CreatorStatus;
  followerCount: number;
  createdAt: Date;
  postingRestrictedUntil: Date | null;
};

export const NO_ACTIVITY_METRICS: MuseEligibilityMetrics = {
  qualifiedViewCount: 0,
  activeWeekCount: 0,
  lastViolationAt: null,
};

export const isAlreadyMuse = (applicant: MuseEligibilityApplicant): boolean =>
  applicant.isCreator || applicant.creatorStatus === CreatorStatus.APPROVED;

export const evaluateEligibility = ({
  applicant,
  metrics,
  thresholds,
  invite,
  now,
}: {
  applicant: MuseEligibilityApplicant;
  metrics: MuseEligibilityMetrics;
  thresholds: MuseEligibilityThresholds;
  invite: { expiresAt: Date } | null;
  now: Date;
}): MuseEligibility => {
  const isShopperAccount = applicant.role === UserRole.CUSTOMER;
  const alreadyMuse = isShopperAccount && isAlreadyMuse(applicant);
  const canBeEvaluated = isShopperAccount && !alreadyMuse;

  const accountAgeDays = differenceInDays(now, applicant.createdAt);
  const activeRestrictionEnd =
    applicant.postingRestrictedUntil && applicant.postingRestrictedUntil > now
      ? applicant.postingRestrictedUntil
      : null;

  const followersMet = applicant.followerCount >= thresholds.minFollowers;
  const viewsMet = metrics.qualifiedViewCount >= thresholds.minQualifiedViews;
  const accountAgeMet = accountAgeDays >= thresholds.minAccountAgeDays;
  const activeWeeksMet = metrics.activeWeekCount >= thresholds.minActiveWeeks;
  const cleanRecordMet = activeRestrictionEnd === null && metrics.lastViolationAt === null;
  const audienceMet = followersMet || viewsMet;

  return {
    isEligible: canBeEvaluated && audienceMet && accountAgeMet && activeWeeksMet && cleanRecordMet,
    isInvited: canBeEvaluated && invite !== null,
    inviteExpiresAt: canBeEvaluated && invite ? invite.expiresAt.toISOString() : null,
    isAlreadyMuse: alreadyMuse,
    audienceMet,
    criteria: {
      followers: {
        current: applicant.followerCount,
        required: thresholds.minFollowers,
        met: followersMet,
      },
      qualifiedViews: {
        current: metrics.qualifiedViewCount,
        required: thresholds.minQualifiedViews,
        windowDays: thresholds.qualifiedViewsWindowDays,
        met: viewsMet,
      },
      accountAge: {
        currentDays: accountAgeDays,
        requiredDays: thresholds.minAccountAgeDays,
        met: accountAgeMet,
      },
      activeWeeks: {
        current: metrics.activeWeekCount,
        required: thresholds.minActiveWeeks,
        windowWeeks: thresholds.activeWeeksWindow,
        met: activeWeeksMet,
      },
      cleanRecord: {
        met: cleanRecordMet,
        restrictedUntil: activeRestrictionEnd?.toISOString() ?? null,
        lastViolationAt: metrics.lastViolationAt,
      },
    },
  };
};

export const readEligibilitySnapshot = (
  applicationId: string,
  storedSnapshot: unknown,
): MuseEligibilitySnapshot | null => {
  if (storedSnapshot === null || storedSnapshot === undefined) return null;
  const parsedSnapshot = museEligibilitySnapshotSchema.safeParse(storedSnapshot);
  if (parsedSnapshot.success) return parsedSnapshot.data;
  logger.warn(`Muse application ${applicationId} has an unreadable eligibility snapshot`);
  return null;
};

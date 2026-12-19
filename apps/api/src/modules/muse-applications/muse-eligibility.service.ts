import { subDays } from "date-fns/subDays";
import { subWeeks } from "date-fns/subWeeks";

import { prisma } from "#db/prisma.js";
import { UserRole } from "#generated/prisma/enums.js";
import logger from "#lib/winston.utils.js";
import { moderationRecordRepository } from "#modules/moderation-records/moderation-record.repository.js";
import {
  type PlatformSettingKey,
  readSettingValue,
} from "#modules/platform-settings/platform-settings.registry.js";
import { platformSettingsService } from "#modules/platform-settings/platform-settings.service.js";
import { userRepository } from "#modules/users/user.repository.js";
import type { UserRecord } from "#modules/users/user.types.js";
import { cacheService } from "#redis/cache.service.js";
import { CACHE_TTL, redisKeys } from "#redis/redis.keys.js";
import { describeError } from "#redis/redis.utils.js";

import { museApplicationErrors } from "./muse-application.errors.js";
import {
  MUSE_ELIGIBILITY_CACHE_NAMESPACE,
  MUSE_ELIGIBILITY_SETTING_KEY,
} from "./muse-eligibility.constants.js";
import { museEligibilityRepository } from "./muse-eligibility.repository.js";
import {
  type MuseEligibility,
  type MuseEligibilityMetrics,
  museEligibilityMetricsSchema,
  type MuseEligibilitySnapshot,
} from "./muse-eligibility.schemas.js";
import {
  evaluateEligibility,
  isAlreadyMuse,
  type MuseEligibilityThresholds,
  NO_ACTIVITY_METRICS,
} from "./muse-eligibility.utils.js";
import { museInviteRepository } from "./muse-invite.repository.js";
import type { MuseInviteRecord } from "./muse-invite.types.js";

type EligibilityAssessment = {
  eligibility: MuseEligibility;
  activeInvite: MuseInviteRecord | null;
};

const loadThresholds = async (): Promise<MuseEligibilityThresholds> => {
  const settingValues = await platformSettingsService.getAll();
  const read = (key: PlatformSettingKey) => readSettingValue(settingValues, key);
  return {
    minFollowers: read(MUSE_ELIGIBILITY_SETTING_KEY.minFollowers),
    minQualifiedViews: read(MUSE_ELIGIBILITY_SETTING_KEY.minQualifiedViews),
    qualifiedViewsWindowDays: read(MUSE_ELIGIBILITY_SETTING_KEY.qualifiedViewsWindowDays),
    minAccountAgeDays: read(MUSE_ELIGIBILITY_SETTING_KEY.minAccountAgeDays),
    minActiveWeeks: read(MUSE_ELIGIBILITY_SETTING_KEY.minActiveWeeks),
    activeWeeksWindow: read(MUSE_ELIGIBILITY_SETTING_KEY.activeWeeksWindow),
    cleanRecordDays: read(MUSE_ELIGIBILITY_SETTING_KEY.cleanRecordDays),
  };
};

const buildMetricsCacheKey = (userId: string, thresholds: MuseEligibilityThresholds): string => {
  const { qualifiedViewsWindowDays, activeWeeksWindow, cleanRecordDays } = thresholds;
  return redisKeys.cache(
    MUSE_ELIGIBILITY_CACHE_NAMESPACE,
    `${userId}:${qualifiedViewsWindowDays}:${activeWeeksWindow}:${cleanRecordDays}`,
  );
};

const readCachedMetrics = async (cacheKey: string): Promise<MuseEligibilityMetrics | null> => {
  try {
    const cachedMetrics = museEligibilityMetricsSchema.safeParse(
      await cacheService.get<unknown>(cacheKey),
    );
    return cachedMetrics.success ? cachedMetrics.data : null;
  } catch (error) {
    logger.warn(`Cache read failed for "${cacheKey}": ${describeError(error)}`);
    return null;
  }
};

const writeCachedMetrics = async (
  cacheKey: string,
  metrics: MuseEligibilityMetrics,
): Promise<void> => {
  try {
    await cacheService.set(cacheKey, metrics, CACHE_TTL.MUSE_ELIGIBILITY_METRICS);
  } catch (error) {
    logger.warn(`Cache write failed for "${cacheKey}": ${describeError(error)}`);
  }
};

const computeMetrics = async (
  userId: string,
  thresholds: MuseEligibilityThresholds,
  now: Date,
): Promise<MuseEligibilityMetrics> => {
  const [qualifiedViewCount, activeWeekCount, lastViolationAt] = await Promise.all([
    museEligibilityRepository.countQualifiedViews(
      userId,
      subDays(now, thresholds.qualifiedViewsWindowDays),
    ),
    museEligibilityRepository.countActiveWeeks(userId, subWeeks(now, thresholds.activeWeeksWindow)),
    moderationRecordRepository.findLatestUpheldViolationAtByAuthor(
      userId,
      subDays(now, thresholds.cleanRecordDays),
      prisma,
    ),
  ]);
  return {
    qualifiedViewCount,
    activeWeekCount,
    lastViolationAt: lastViolationAt?.toISOString() ?? null,
  };
};

const resolveMetrics = async (
  userId: string,
  thresholds: MuseEligibilityThresholds,
  now: Date,
  shouldUseCache: boolean,
): Promise<MuseEligibilityMetrics> => {
  const cacheKey = buildMetricsCacheKey(userId, thresholds);
  if (shouldUseCache) {
    const cachedMetrics = await readCachedMetrics(cacheKey);
    if (cachedMetrics) return cachedMetrics;
  }
  const metrics = await computeMetrics(userId, thresholds, now);
  await writeCachedMetrics(cacheKey, metrics);
  return metrics;
};

const assess = async (
  user: UserRecord,
  shouldUseCache: boolean,
): Promise<EligibilityAssessment> => {
  const now = new Date();
  const thresholds = await loadThresholds();
  const hasNothingToEvaluate = user.role !== UserRole.CUSTOMER || isAlreadyMuse(user);

  const [metrics, activeInvite] = hasNothingToEvaluate
    ? [NO_ACTIVITY_METRICS, null]
    : await Promise.all([
        resolveMetrics(user.id, thresholds, now, shouldUseCache),
        museInviteRepository.findActiveForUser(user.id, now),
      ]);

  return {
    eligibility: evaluateEligibility({
      applicant: user,
      metrics,
      thresholds,
      invite: activeInvite,
      now,
    }),
    activeInvite,
  };
};

export const museEligibilityService = {
  loadThresholds,

  async getEligibility(userId: string): Promise<MuseEligibility> {
    const user = await userRepository.findById(userId);
    if (!user) throw museApplicationErrors.userNotFound();
    const { eligibility } = await assess(user, true);
    return eligibility;
  },

  assessForSubmission(user: UserRecord): Promise<EligibilityAssessment> {
    return assess(user, false);
  },

  async captureSnapshot(
    user: UserRecord,
    { eligibility, activeInvite }: EligibilityAssessment,
  ): Promise<MuseEligibilitySnapshot> {
    const signalCounts = await museEligibilityRepository.countReviewerSignals(user.id);
    return {
      capturedAt: new Date().toISOString(),
      eligibility,
      signals: {
        ...signalCounts,
        accountCreatedAt: user.createdAt.toISOString(),
        invite: activeInvite
          ? {
              invitedBy: activeInvite.invitedBy,
              note: activeInvite.note,
              invitedAt: activeInvite.createdAt.toISOString(),
            }
          : null,
      },
    };
  },
};

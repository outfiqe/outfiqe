import { subDays } from "date-fns/subDays";

import { env } from "#config/env.config.js";
import { museEligibilityReachedTemplate } from "#email-templates/account.templates.js";
import { DomainEvents, eventBus } from "#events/event-bus.js";
import { sendEmail } from "#lib/email.utils.js";
import logger from "#lib/winston.utils.js";
import { cacheService } from "#redis/cache.service.js";
import { redisKeys } from "#redis/redis.keys.js";
import { describeError } from "#redis/redis.utils.js";

import { MUSE_APPLICATION_WEB_PATH } from "./muse-application.constants.js";
import {
  MUSE_ELIGIBILITY_NOTICE_BATCH_SIZE,
  MUSE_ELIGIBILITY_NOTICE_CURSOR_ID,
  MUSE_ELIGIBILITY_NOTICE_CURSOR_NAMESPACE,
  MUSE_ELIGIBILITY_NOTICE_CURSOR_TTL_SECONDS,
  MUSE_ELIGIBILITY_NOTICE_MAX_BATCHES_PER_RUN,
} from "./muse-eligibility.constants.js";
import {
  museEligibilityRepository,
  type MuseNoticeCandidate,
} from "./muse-eligibility.repository.js";
import { museEligibilityService } from "./muse-eligibility.service.js";

const noticeCursorKey = redisKeys.cache(
  MUSE_ELIGIBILITY_NOTICE_CURSOR_NAMESPACE,
  MUSE_ELIGIBILITY_NOTICE_CURSOR_ID,
);

const readNoticeCursor = async (): Promise<string | null> => {
  try {
    return await cacheService.get<string>(noticeCursorKey);
  } catch (error) {
    logger.warn(`Muse eligibility notice cursor read failed: ${describeError(error)}`);
    return null;
  }
};

const writeNoticeCursor = async (lastUserId: string | null): Promise<void> => {
  try {
    if (lastUserId === null) {
      await cacheService.invalidate(noticeCursorKey);
      return;
    }
    await cacheService.set(noticeCursorKey, lastUserId, MUSE_ELIGIBILITY_NOTICE_CURSOR_TTL_SECONDS);
  } catch (error) {
    logger.warn(`Muse eligibility notice cursor write failed: ${describeError(error)}`);
  }
};

const sendEligibilityEmail = async (candidate: MuseNoticeCandidate): Promise<void> => {
  const applicationUrl = `${env.FRONTEND_URL}${MUSE_APPLICATION_WEB_PATH}`;
  const { subject, html } = museEligibilityReachedTemplate({ applicationUrl });
  const isDelivered = await sendEmail({
    to: candidate.email,
    subject,
    body: `You can now apply to become an Outfiqe muse. Tag the pieces you wear and earn when people buy them. Start your application: ${applicationUrl}`,
    html,
  });
  if (!isDelivered) {
    logger.error(`Muse eligibility email was not delivered to member ${candidate.id}`);
  }
};

const announceEligibility = async (candidate: MuseNoticeCandidate): Promise<void> => {
  const claimedAt = new Date();
  const isClaimed = await museEligibilityRepository.claimNotice(candidate.id, claimedAt);
  if (!isClaimed) return;

  try {
    await eventBus.publish(DomainEvents.MUSE_ELIGIBILITY_REACHED, { userId: candidate.id });
  } catch (error) {
    await museEligibilityRepository.releaseNotice(candidate.id, claimedAt);
    throw error;
  }
  await sendEligibilityEmail(candidate).catch((error: unknown) => {
    logger.error(
      `Muse eligibility email failed for member ${candidate.id}: ${describeError(error)}`,
    );
  });
};

const announceIfEligible = async (candidate: MuseNoticeCandidate): Promise<void> => {
  try {
    const { isEligible } = await museEligibilityService.getEligibility(candidate.id);
    if (isEligible) await announceEligibility(candidate);
  } catch (error) {
    logger.error(
      `Muse eligibility notice failed for member ${candidate.id}: ${describeError(error)}`,
    );
  }
};

export const runMuseEligibilityNotice = async (): Promise<void> => {
  const now = new Date();
  const { minFollowers, minAccountAgeDays, qualifiedViewsWindowDays } =
    await museEligibilityService.loadThresholds();
  let afterUserId = await readNoticeCursor();

  for (
    let batchNumber = 0;
    batchNumber < MUSE_ELIGIBILITY_NOTICE_MAX_BATCHES_PER_RUN;
    batchNumber += 1
  ) {
    const candidates = await museEligibilityRepository.findNoticeCandidates({
      afterUserId,
      now,
      minFollowers,
      accountCreatedBefore: subDays(now, minAccountAgeDays),
      qualifiedViewsSince: subDays(now, qualifiedViewsWindowDays),
      limit: MUSE_ELIGIBILITY_NOTICE_BATCH_SIZE,
    });
    for (const candidate of candidates) {
      await announceIfEligible(candidate);
    }

    const isScanFinished = candidates.length < MUSE_ELIGIBILITY_NOTICE_BATCH_SIZE;
    afterUserId = isScanFinished ? null : (candidates.at(-1)?.id ?? null);
    if (isScanFinished) break;
  }

  await writeNoticeCursor(afterUserId);
};

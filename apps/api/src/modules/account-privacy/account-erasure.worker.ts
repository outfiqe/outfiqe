import { addMilliseconds } from "date-fns/addMilliseconds";

import { env } from "#config/env.config.js";
import { prisma } from "#db/prisma.js";
import { AccountErasureStatus } from "#generated/prisma/enums.js";
import { sendEmail } from "#lib/email.utils.js";
import logger from "#lib/winston.utils.js";
import { describeError } from "#redis/redis.utils.js";

import { isErasureHeld } from "./account-erasure.holds.js";
import { sendDueErasureNotices } from "./account-erasure.notice.js";
import { accountErasureRepository, ERASURE_STEP_ORDER } from "./account-erasure.repository.js";
import { ERASURE_STEP_RUNNERS } from "./account-erasure.steps.js";
import {
  ERASURE_ERROR_MAX_LENGTH,
  ERASURE_MAX_STEP_ATTEMPTS,
  ERASURE_PAUSE_RECHECK_INTERVAL_MS,
  ERASURE_RETRY_BASE_DELAY_MS,
  ERASURE_RETRY_MAX_DELAY_MS,
  ERASURE_STEP_RESULT,
  ERASURE_SWEEP_BATCH_SIZE,
} from "./account-privacy.constants.js";

const NOTHING = 0;
const FIRST_ATTEMPT = 1;
const BACKOFF_FACTOR = 2;

type ErasureTarget = { id: string; userId: string };

const backoffDelayMs = (attempts: number): number =>
  Math.min(
    ERASURE_RETRY_BASE_DELAY_MS * BACKOFF_FACTOR ** (attempts - FIRST_ATTEMPT),
    ERASURE_RETRY_MAX_DELAY_MS,
  );

const alertOperationsAboutStuckErasure = async (
  stepId: string,
  step: string,
  closureRequestId: string,
): Promise<void> => {
  await accountErasureRepository.markStepAlerted(stepId, new Date());
  void sendEmail({
    to: env.OPS_NOTIFICATION_EMAIL,
    subject: "An account erasure step keeps failing",
    body: `Erasure step ${step} for closure request ${closureRequestId} failed ${ERASURE_MAX_STEP_ATTEMPTS} times and will not be retried automatically.`,
    html: `<p>Erasure step <strong>${step}</strong> for closure request <code>${closureRequestId}</code> failed ${ERASURE_MAX_STEP_ATTEMPTS} times and will not be retried automatically.</p>`,
  });
};

const recordFailure = async (
  target: ErasureTarget,
  step: { id: string; step: string; attempts: number },
  error: unknown,
): Promise<void> => {
  logger.error(
    `Erasure step ${step.step} failed for account ${target.userId}: ${describeError(error)}`,
  );
  const { attempts, alertedAt } = await accountErasureRepository.recordStepFailure(step.id, {
    lastError: describeError(error).slice(0, ERASURE_ERROR_MAX_LENGTH),
    nextAttemptAt: addMilliseconds(new Date(), backoffDelayMs(step.attempts + FIRST_ATTEMPT)),
  });
  if (attempts >= ERASURE_MAX_STEP_ATTEMPTS) {
    await accountErasureRepository.setErasureStatus(target.id, AccountErasureStatus.FAILED);
  }
  if (attempts >= ERASURE_MAX_STEP_ATTEMPTS && !alertedAt) {
    await alertOperationsAboutStuckErasure(step.id, step.step, target.id);
  }
};

const runStepsInOrder = async (target: ErasureTarget, now: Date): Promise<void> => {
  const steps = await accountErasureRepository.listSteps(target.id);
  const orderedSteps = ERASURE_STEP_ORDER.flatMap((name) =>
    steps.filter(({ step }) => step === name),
  );

  for (const step of orderedSteps) {
    if (step.doneAt) continue;
    const isWaitingToRetry = step.nextAttemptAt !== null && step.nextAttemptAt > now;
    if (step.attempts >= ERASURE_MAX_STEP_ATTEMPTS || isWaitingToRetry) return;
    try {
      const result = await ERASURE_STEP_RUNNERS[step.step]({
        userId: target.userId,
        closureRequestId: target.id,
      });
      if (result === ERASURE_STEP_RESULT.WAITING) {
        await accountErasureRepository.deferStep(
          step.id,
          addMilliseconds(new Date(), ERASURE_PAUSE_RECHECK_INTERVAL_MS),
        );
        await accountErasureRepository.setErasureStatus(target.id, AccountErasureStatus.PAUSED);
        return;
      }
      await accountErasureRepository.markStepDone(step.id, new Date());
    } catch (error) {
      await recordFailure(target, step, error);
      return;
    }
  }
};

const claimDueAccounts = async (now: Date): Promise<void> => {
  let claimedCount = NOTHING;
  let cursor: string | undefined;
  while (claimedCount < ERASURE_SWEEP_BATCH_SIZE) {
    const claimable = await accountErasureRepository.listClaimable({
      now,
      take: ERASURE_SWEEP_BATCH_SIZE,
      cursor,
    });
    for (const { id, userId } of claimable) {
      try {
        const isClaimed = await prisma.$transaction((tx) =>
          accountErasureRepository.claim({ requestId: id, userId, now }, tx),
        );
        if (isClaimed) {
          claimedCount += 1;
          logger.info(`Account ${userId} claimed for erasure (request ${id})`);
        }
      } catch (error) {
        logger.error(`Could not claim account ${userId} for erasure: ${describeError(error)}`);
      }
    }
    if (claimable.length < ERASURE_SWEEP_BATCH_SIZE) return;
    cursor = claimable.at(-1)?.id;
  }
};

const resumeClearedPauses = async (): Promise<void> => {
  let cursor: string | undefined;
  for (;;) {
    const paused = await accountErasureRepository.listPaused({
      take: ERASURE_SWEEP_BATCH_SIZE,
      cursor,
    });
    for (const { id, userId } of paused) {
      try {
        if (!(await isErasureHeld(userId, prisma))) {
          await accountErasureRepository.resumePausedErasure(id);
          logger.info(`Erasure of account ${userId} resumed (request ${id})`);
        }
      } catch (error) {
        logger.error(`Could not resume erasure of account ${userId}: ${describeError(error)}`);
      }
    }
    if (paused.length < ERASURE_SWEEP_BATCH_SIZE) return;
    cursor = paused.at(-1)?.id;
  }
};

const runDueSteps = async (now: Date): Promise<void> => {
  let cursor: string | undefined;
  for (;;) {
    const batch = await accountErasureRepository.listWithWorkDue({
      now,
      take: ERASURE_SWEEP_BATCH_SIZE,
      cursor,
    });
    for (const target of batch) await runStepsInOrder(target, now);
    if (batch.length < ERASURE_SWEEP_BATCH_SIZE) return;
    cursor = batch.at(-1)?.id;
  }
};

export const accountErasureWorker = {
  async runSweep(now: Date = new Date()): Promise<void> {
    await claimDueAccounts(now);
    await resumeClearedPauses();
    await runDueSteps(now);
    await sendDueErasureNotices(now);
  },
};

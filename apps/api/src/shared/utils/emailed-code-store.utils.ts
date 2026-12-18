import { millisecondsInSecond } from "date-fns/constants";

import { env } from "#config/env.config.js";
import {
  EMAILED_CODE_MAX_ATTEMPTS,
  EMAILED_CODE_RESEND_COOLDOWN_SECONDS,
  EMAILED_CODE_TTL_SECONDS,
} from "#constants/emailed-code.constants.js";
import type { EmailedCodePurpose } from "#constants/enums/emailed-code.enum.js";
import {
  generateEmailedCode,
  hashEmailedCode,
  isMatchingEmailedCodeHash,
} from "#lib/emailed-code.utils.js";
import logger from "#lib/winston.utils.js";
import { AppError } from "#middlewares/error-handler.js";
import { redis } from "#redis/redis.client.js";
import { redisKeys } from "#redis/redis.keys.js";
import { describeError } from "#redis/redis.utils.js";

const SET_ONLY_IF_ABSENT = "NX";
const SECONDS_UNIT = "EX";
const COOLDOWN_MARKER = "1";
const MIN_RETRY_AFTER_SECONDS = 1;
const NOTHING_DELETED = 0;

type EmailedCodeErrors = {
  invalid: () => AppError;
  burned: () => AppError;
  cooldown: (retryAfterSeconds: number) => AppError;
  unavailable: () => AppError;
};

export const createEmailedCodeStore = (purpose: EmailedCodePurpose, errors: EmailedCodeErrors) => {
  const withCodeStore = async <Result>(operation: () => Promise<Result>): Promise<Result> => {
    try {
      return await operation();
    } catch (error) {
      if (error instanceof AppError) throw error;
      logger.error(`Emailed code store failed for ${purpose}: ${describeError(error)}`);
      throw errors.unavailable();
    }
  };

  const hashFor = (userId: string, code: string) =>
    hashEmailedCode(purpose, userId, code, env.JWT_SECRET);

  const discardUsed = async (userId: string): Promise<void> => {
    try {
      await redis.del(
        redisKeys.emailedCode(purpose, userId),
        redisKeys.emailedCodeAttempts(purpose, userId),
      );
    } catch (error) {
      logger.error(`Failed to discard used ${purpose} code for ${userId}: ${describeError(error)}`);
    }
  };

  const issue = (userId: string): Promise<string> =>
    withCodeStore(async () => {
      const cooldownKey = redisKeys.emailedCodeCooldown(purpose, userId);
      const cooldownStarted = await redis.set(
        cooldownKey,
        COOLDOWN_MARKER,
        SECONDS_UNIT,
        EMAILED_CODE_RESEND_COOLDOWN_SECONDS,
        SET_ONLY_IF_ABSENT,
      );
      if (cooldownStarted === null) {
        const retryAfterSeconds = await redis.ttl(cooldownKey);
        throw errors.cooldown(Math.max(retryAfterSeconds, MIN_RETRY_AFTER_SECONDS));
      }

      const code = generateEmailedCode();
      await redis.del(redisKeys.emailedCodeAttempts(purpose, userId));
      await redis.set(
        redisKeys.emailedCode(purpose, userId),
        hashFor(userId, code),
        SECONDS_UNIT,
        EMAILED_CODE_TTL_SECONDS,
      );
      return code;
    });

  const withdrawIssued = (userId: string): Promise<void> =>
    withCodeStore(async () => {
      await redis.del(
        redisKeys.emailedCode(purpose, userId),
        redisKeys.emailedCodeAttempts(purpose, userId),
        redisKeys.emailedCodeCooldown(purpose, userId),
      );
    });

  const assertValid = (userId: string, submittedCode: string): Promise<void> =>
    withCodeStore(async () => {
      const attemptCount = await redis.incrWithExpiry(
        redisKeys.emailedCodeAttempts(purpose, userId),
        EMAILED_CODE_TTL_SECONDS * millisecondsInSecond,
      );
      if (attemptCount > EMAILED_CODE_MAX_ATTEMPTS) throw errors.burned();

      const storedHash = await redis.get(redisKeys.emailedCode(purpose, userId));
      if (storedHash === null) throw errors.invalid();

      if (isMatchingEmailedCodeHash(hashFor(userId, submittedCode), storedHash)) return;

      if (attemptCount === EMAILED_CODE_MAX_ATTEMPTS) {
        await redis.del(redisKeys.emailedCode(purpose, userId));
        throw errors.burned();
      }
      throw errors.invalid();
    });

  const claimValid = async (userId: string, submittedCode: string): Promise<void> => {
    await assertValid(userId, submittedCode);
    await withCodeStore(async () => {
      const deletedCount = await redis.del(redisKeys.emailedCode(purpose, userId));
      if (deletedCount === NOTHING_DELETED) throw errors.invalid();
      await redis.del(redisKeys.emailedCodeAttempts(purpose, userId));
    });
  };

  return { issue, withdrawIssued, assertValid, claimValid, discardUsed };
};

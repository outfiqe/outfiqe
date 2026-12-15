import { millisecondsInSecond } from "date-fns/constants";

import { env } from "#config/env.config.js";
import logger from "#lib/winston.utils.js";
import { AppError } from "#middlewares/error-handler.js";
import { redis } from "#redis/redis.client.js";
import { redisKeys } from "#redis/redis.keys.js";
import { describeError } from "#redis/redis.utils.js";

import {
  generateClosureCode,
  hashClosureCode,
  isMatchingClosureCodeHash,
} from "./account-closure.code.utils.js";
import {
  CLOSURE_CODE_MAX_ATTEMPTS,
  CLOSURE_CODE_RESEND_COOLDOWN_SECONDS,
  CLOSURE_CODE_TTL_SECONDS,
} from "./account-privacy.constants.js";
import { accountPrivacyErrors } from "./account-privacy.errors.js";

const SET_ONLY_IF_ABSENT = "NX";
const SECONDS_UNIT = "EX";
const COOLDOWN_MARKER = "1";
const MIN_RETRY_AFTER_SECONDS = 1;

const withCodeStore = async <Result>(operation: () => Promise<Result>): Promise<Result> => {
  try {
    return await operation();
  } catch (error) {
    if (error instanceof AppError) throw error;
    logger.error(`Account closure code store failed: ${describeError(error)}`);
    throw accountPrivacyErrors.closureCodeUnavailable();
  }
};

export const discardUsedClosureCode = async (userId: string): Promise<void> => {
  try {
    await redis.del(redisKeys.closureCode(userId), redisKeys.closureCodeAttempts(userId));
  } catch (error) {
    logger.error(`Failed to discard used closure code for ${userId}: ${describeError(error)}`);
  }
};

export const issueClosureCode = (userId: string): Promise<string> =>
  withCodeStore(async () => {
    const cooldownKey = redisKeys.closureCodeCooldown(userId);
    const cooldownStarted = await redis.set(
      cooldownKey,
      COOLDOWN_MARKER,
      SECONDS_UNIT,
      CLOSURE_CODE_RESEND_COOLDOWN_SECONDS,
      SET_ONLY_IF_ABSENT,
    );
    if (cooldownStarted === null) {
      const retryAfterSeconds = await redis.ttl(cooldownKey);
      throw accountPrivacyErrors.closureCodeCooldown(
        Math.max(retryAfterSeconds, MIN_RETRY_AFTER_SECONDS),
      );
    }

    const code = generateClosureCode();
    await redis.del(redisKeys.closureCodeAttempts(userId));
    await redis.set(
      redisKeys.closureCode(userId),
      hashClosureCode(userId, code, env.JWT_SECRET),
      SECONDS_UNIT,
      CLOSURE_CODE_TTL_SECONDS,
    );
    return code;
  });

export const withdrawIssuedClosureCode = (userId: string): Promise<void> =>
  withCodeStore(async () => {
    await redis.del(
      redisKeys.closureCode(userId),
      redisKeys.closureCodeAttempts(userId),
      redisKeys.closureCodeCooldown(userId),
    );
  });

export const assertClosureCodeValid = (userId: string, submittedCode: string): Promise<void> =>
  withCodeStore(async () => {
    const attemptCount = await redis.incrWithExpiry(
      redisKeys.closureCodeAttempts(userId),
      CLOSURE_CODE_TTL_SECONDS * millisecondsInSecond,
    );
    if (attemptCount > CLOSURE_CODE_MAX_ATTEMPTS) throw accountPrivacyErrors.closureCodeBurned();

    const storedHash = await redis.get(redisKeys.closureCode(userId));
    if (storedHash === null) throw accountPrivacyErrors.closureCodeInvalid();

    const submittedHash = hashClosureCode(userId, submittedCode, env.JWT_SECRET);
    if (isMatchingClosureCodeHash(submittedHash, storedHash)) return;

    if (attemptCount === CLOSURE_CODE_MAX_ATTEMPTS) {
      await redis.del(redisKeys.closureCode(userId));
      throw accountPrivacyErrors.closureCodeBurned();
    }
    throw accountPrivacyErrors.closureCodeInvalid();
  });

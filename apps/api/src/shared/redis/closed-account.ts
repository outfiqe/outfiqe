import { env } from "#config/env.config.js";
import { parseDurationMs } from "#lib/duration.utils.js";
import logger from "#lib/winston.utils.js";

import { redis } from "./redis.client.js";
import { redisKeys } from "./redis.keys.js";
import { describeError } from "./redis.utils.js";

const MS_PER_SECOND = 1_000;
const CLOSED_FLAG_VALUE = "1";

export const markAccountClosed = async (userId: string): Promise<void> => {
  const accessTokenLifetimeSeconds = Math.ceil(parseDurationMs(env.JWT_ACCESS_TTL) / MS_PER_SECOND);
  try {
    await redis.set(
      redisKeys.closedAccount(userId),
      CLOSED_FLAG_VALUE,
      "EX",
      accessTokenLifetimeSeconds,
    );
  } catch (error) {
    logger.error(`Failed to write closed account flag for ${userId}: ${describeError(error)}`);
  }
};

export const clearAccountClosed = async (userId: string): Promise<void> => {
  try {
    await redis.del(redisKeys.closedAccount(userId));
  } catch (error) {
    logger.error(`Failed to clear closed account flag for ${userId}: ${describeError(error)}`);
  }
};

export const isAccountMarkedClosed = async (userId: string): Promise<boolean> => {
  try {
    return (await redis.get(redisKeys.closedAccount(userId))) !== null;
  } catch (error) {
    logger.error(`Closed account flag check failed for ${userId}: ${describeError(error)}`);
    return false;
  }
};

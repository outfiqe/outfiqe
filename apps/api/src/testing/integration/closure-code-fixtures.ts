import { env } from "#config/env.config.js";
import { hashClosureCode } from "#modules/account-privacy/account-closure.code.utils.js";
import { CLOSURE_CODE_TTL_SECONDS } from "#modules/account-privacy/account-privacy.constants.js";
import { redis } from "#redis/redis.client.js";
import { redisKeys } from "#redis/redis.keys.js";

export const TEST_CLOSURE_CODE = "246810";

export const seedClosureCode = async (
  userId: string,
  code: string = TEST_CLOSURE_CODE,
): Promise<void> => {
  await redis.del(redisKeys.closureCodeAttempts(userId), redisKeys.closureCodeCooldown(userId));
  await redis.set(
    redisKeys.closureCode(userId),
    hashClosureCode(userId, code, env.JWT_SECRET),
    "EX",
    CLOSURE_CODE_TTL_SECONDS,
  );
};

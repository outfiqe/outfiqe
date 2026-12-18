import { env } from "#config/env.config.js";
import { EMAILED_CODE_TTL_SECONDS } from "#constants/emailed-code.constants.js";
import type { EmailedCodePurpose } from "#constants/enums/emailed-code.enum.js";
import { hashEmailedCode } from "#lib/emailed-code.utils.js";
import { redis } from "#redis/redis.client.js";
import { redisKeys } from "#redis/redis.keys.js";

export const TEST_EMAILED_CODE = "246810";

export const seedEmailedCode = async (
  purpose: EmailedCodePurpose,
  userId: string,
  code: string = TEST_EMAILED_CODE,
): Promise<void> => {
  await redis.del(
    redisKeys.emailedCodeAttempts(purpose, userId),
    redisKeys.emailedCodeCooldown(purpose, userId),
  );
  await redis.set(
    redisKeys.emailedCode(purpose, userId),
    hashEmailedCode(purpose, userId, code, env.JWT_SECRET),
    "EX",
    EMAILED_CODE_TTL_SECONDS,
  );
};

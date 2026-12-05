import type { ClientContext } from "ioredis";
import { Redis } from "ioredis";

import { env } from "#config/env.config.js";
import { computeBackoffDelayMs } from "#lib/backoff.utils.js";

import { attachRedisLifecycleLogging } from "./redis.utils.js";

const MAX_RETRIES_PER_REQUEST = 3;

declare module "ioredis" {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars -- must match ioredis's own declaration to merge
  interface RedisCommander<Context extends ClientContext = { type: "default" }> {
    incrWithExpiry(key: string, windowMs: number): Promise<number>;
    consumeAllowances(
      numberOfKeys: number,
      ...keysThenAmountThenLimitWindowPairs: (string | number)[]
    ): Promise<[exceededKeyPosition: number, exceededKeyTtlMs: number]>;
  }
}

export const redis = new Redis(env.REDIS_URL, {
  maxRetriesPerRequest: MAX_RETRIES_PER_REQUEST,
  retryStrategy: computeBackoffDelayMs,
});

redis.defineCommand("incrWithExpiry", {
  numberOfKeys: 1,
  lua: `
    local current = redis.call("INCR", KEYS[1])
    if tonumber(current) == 1 then
      redis.call("PEXPIRE", KEYS[1], ARGV[1])
    end
    return current
  `,
});

redis.defineCommand("consumeAllowances", {
  lua: `
    local amount = tonumber(ARGV[1])
    for position, key in ipairs(KEYS) do
      local limit = tonumber(ARGV[position * 2])
      local used = tonumber(redis.call("GET", key) or "0")
      if used + amount > limit then
        return { position, redis.call("PTTL", key) }
      end
    end
    for position, key in ipairs(KEYS) do
      redis.call("INCRBY", key, amount)
      if redis.call("PTTL", key) < 0 then
        redis.call("PEXPIRE", key, ARGV[position * 2 + 1])
      end
    end
    return { 0, 0 }
  `,
});

attachRedisLifecycleLogging(redis, "redis");

export const disconnectRedis = async () => {
  await redis.quit();
};

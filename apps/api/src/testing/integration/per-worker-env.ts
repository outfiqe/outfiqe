import { resolvePoolId, workerDatabaseUrl, workerRedisUrl } from "./worker-pool.js";
import { claimWorkerSlot } from "./worker-slot.js";

const BASE_DATABASE_URL_KEY = "INTEGRATION_BASE_DATABASE_URL";
const BASE_REDIS_URL_KEY = "INTEGRATION_BASE_REDIS_URL";
const FALLBACK_REDIS_URL = "redis://localhost:6379";

const baseDatabaseUrl = process.env[BASE_DATABASE_URL_KEY] ?? process.env.DATABASE_URL;

if (!baseDatabaseUrl) {
  throw new Error(
    "Integration worker started without DATABASE_URL. vitest.config.ts's integration `env` " +
      "block is expected to seed it from .env.test's TEST_DATABASE_URL before setup files run.",
  );
}

const baseRedisUrl = process.env[BASE_REDIS_URL_KEY] ?? process.env.REDIS_URL ?? FALLBACK_REDIS_URL;
process.env[BASE_DATABASE_URL_KEY] = baseDatabaseUrl;
process.env[BASE_REDIS_URL_KEY] = baseRedisUrl;

const claimedPoolId = await claimWorkerSlot(baseDatabaseUrl, resolvePoolId());
process.env.DATABASE_URL = workerDatabaseUrl(baseDatabaseUrl, claimedPoolId);
process.env.REDIS_URL = workerRedisUrl(baseRedisUrl, claimedPoolId);

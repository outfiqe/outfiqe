import { afterAll, afterEach, beforeAll } from "vitest";

import { prisma } from "#db/prisma.js";
import { disconnectRedis, redis } from "#redis/redis.client.js";

import { releaseWorkerSlot } from "./worker-slot.js";

beforeAll(async () => {
  await resetDatabase();
  await resetEphemeralRedisState();
});

afterEach(async () => {
  await resetDatabase();
  await resetEphemeralRedisState();
});

afterAll(async () => {
  await prisma.$disconnect();
  await disconnectRedis();
  await releaseWorkerSlot();
});

const REFERENCE_DATA_TABLES = ["_prisma_migrations", "locations"];
const NO_ROWS_DELETED = 0;

const restoreLocationReferenceData = async (): Promise<void> => {
  let deletedRowCount: number;
  do {
    deletedRowCount = await prisma.$executeRaw`
      DELETE FROM locations AS staff_added
      WHERE staff_added.source_code IS NULL
        AND NOT EXISTS (SELECT 1 FROM locations AS child WHERE child.parent_id = staff_added.id)
    `;
  } while (deletedRowCount > NO_ROWS_DELETED);
  await prisma.$executeRaw`UPDATE locations SET is_active = true, is_delivery_enabled = true
    WHERE is_active = false OR is_delivery_enabled = false`;
};

const truncateNonReferenceTables = async (): Promise<void> => {
  const tables = await prisma.$queryRaw<{ tablename: string }[]>`
    SELECT tablename FROM pg_tables
    WHERE schemaname = 'public' AND NOT (tablename = ANY(${REFERENCE_DATA_TABLES}))
  `;
  if (tables.length === 0) return;

  const quotedTableNames = tables.map(({ tablename }) => `"public"."${tablename}"`).join(", ");
  await prisma.$executeRawUnsafe(`TRUNCATE TABLE ${quotedTableNames} RESTART IDENTITY CASCADE;`);
};

const resetDatabase = async (): Promise<void> => {
  await truncateNonReferenceTables();
  await restoreLocationReferenceData();
};

const EPHEMERAL_REDIS_KEY_PATTERNS = [
  "ratelimit:*",
  "auth:login-lockout:*",
  "platform:nav-access:*",
];

const resetEphemeralRedisState = async (): Promise<void> => {
  const keysPerPattern = await Promise.all(
    EPHEMERAL_REDIS_KEY_PATTERNS.map((pattern) => redis.keys(pattern)),
  );
  const keys = keysPerPattern.flat();
  if (keys.length === 0) return;

  await redis.del(...keys);
};

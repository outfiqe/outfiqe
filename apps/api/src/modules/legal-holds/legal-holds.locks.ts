import { Prisma } from "#generated/prisma/client.js";
import type { LegalHoldTarget } from "#generated/prisma/enums.js";
import type { DbClient } from "#types/db.types.js";

import { LEGAL_HOLD_TARGET_TABLES } from "./legal-holds.constants.js";

const NOTHING = 0;

export const lockHoldableRows = async (
  client: DbClient,
  targetType: LegalHoldTarget,
  targetIds: string[],
): Promise<void> => {
  if (targetIds.length === NOTHING) return;
  await client.$queryRaw(
    Prisma.sql`SELECT id FROM ${Prisma.raw(LEGAL_HOLD_TARGET_TABLES[targetType])} WHERE id = ANY(${targetIds}::uuid[]) FOR UPDATE`,
  );
};

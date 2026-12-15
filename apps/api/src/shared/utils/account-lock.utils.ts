import { CLOSED_ACCOUNT_STATUSES } from "#constants/account-status.constants.js";
import { Prisma } from "#generated/prisma/client.js";
import type { DbClient } from "#types/db.types.js";

type LockedAccountRow = { id: string };

export const lockAccountAndCheckOpen = async (
  userId: string,
  client: DbClient,
): Promise<boolean> => {
  // A no-op write, not FOR SHARE: only a real row update makes a concurrent serializable closure fail.
  const lockedAccounts = await client.$queryRaw<LockedAccountRow[]>(Prisma.sql`
    UPDATE users SET account_status = account_status
    WHERE id = ${userId}::uuid
      AND account_status::text NOT IN (${Prisma.join(CLOSED_ACCOUNT_STATUSES)})
    RETURNING id
  `);
  return lockedAccounts.length > 0;
};

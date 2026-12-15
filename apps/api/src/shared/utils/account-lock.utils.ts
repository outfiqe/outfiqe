import { Prisma } from "#generated/prisma/client.js";
import type { AccountStatus } from "#generated/prisma/enums.js";
import type { DbClient } from "#types/db.types.js";

import { isClosedAccountStatus } from "./account-status.utils.js";

type AccountStatusRow = { account_status: AccountStatus };

export const lockAccountAndCheckOpen = async (
  userId: string,
  client: DbClient,
): Promise<boolean> => {
  const [row] = await client.$queryRaw<AccountStatusRow[]>(
    Prisma.sql`SELECT account_status FROM users WHERE id = ${userId}::uuid FOR SHARE`,
  );
  return row !== undefined && !isClosedAccountStatus(row.account_status);
};

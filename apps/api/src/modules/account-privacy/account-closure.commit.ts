import { ACCOUNT_REOPEN_WINDOW_DAYS, WEB_REVALIDATE_TAGS } from "@outfiqe/utils";
import { addDays } from "date-fns/addDays";

import { prisma } from "#db/prisma.js";
import { Prisma } from "#generated/prisma/client.js";
import { isTransactionConflictError } from "#lib/prisma.utils.js";
import { revalidateWebCache } from "#lib/web-cache.utils.js";
import logger from "#lib/winston.utils.js";
import { authRepository } from "#modules/auth/auth.repository.js";
import { userRepository } from "#modules/users/user.repository.js";
import { markAccountClosed } from "#redis/closed-account.js";
import { describeError } from "#redis/redis.utils.js";
import { userRoom } from "#socket/socket.keys.js";
import { getIO } from "#socket/socket.server.js";

import { accountPrivacyErrors } from "./account-privacy.errors.js";

const CLOSE_UNDERLYING_CONNECTION = true;

export type ClosureTiming = { resolvedAt: Date; reopenableUntil: Date };

const disconnectSockets = async (userId: string): Promise<void> => {
  try {
    await getIO().in(userRoom(userId)).disconnectSockets(CLOSE_UNDERLYING_CONNECTION);
  } catch (error) {
    logger.error(`Failed to disconnect closed account ${userId}: ${describeError(error)}`);
  }
};

export const commitClosure = async ({
  userId,
  recordClosure,
}: {
  userId: string;
  recordClosure: (tx: Prisma.TransactionClient, timing: ClosureTiming) => Promise<void>;
}): Promise<ClosureTiming> => {
  let timing: ClosureTiming;
  try {
    timing = await prisma.$transaction(
      async (tx) => {
        const resolvedAt = new Date();
        const reopenableUntil = addDays(resolvedAt, ACCOUNT_REOPEN_WINDOW_DAYS);

        const closureTiming = { resolvedAt, reopenableUntil };
        await recordClosure(tx, closureTiming);
        const wasActive = await userRepository.closeActiveAccount(userId, tx);
        if (!wasActive) throw accountPrivacyErrors.closureConflict();
        await authRepository.deleteAllRefreshTokensForUser(userId, tx);
        return closureTiming;
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
  } catch (error) {
    if (isTransactionConflictError(error)) throw accountPrivacyErrors.closureConflict();
    throw error;
  }

  await markAccountClosed(userId);
  await disconnectSockets(userId);
  void revalidateWebCache([WEB_REVALIDATE_TAGS.peopleContent]);
  return timing;
};

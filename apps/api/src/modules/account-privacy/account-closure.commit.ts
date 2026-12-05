import { ACCOUNT_REOPEN_WINDOW_DAYS, WEB_REVALIDATE_TAGS } from "@outfiqe/utils";
import { addDays } from "date-fns/addDays";

import { env } from "#config/env.config.js";
import { TokenPurpose } from "#constants/enums/auth.enum.js";
import { prisma } from "#db/prisma.js";
import { accountClosedTemplate } from "#email-templates/account.templates.js";
import { Prisma } from "#generated/prisma/client.js";
import { AccountStatus } from "#generated/prisma/enums.js";
import { sendEmail } from "#lib/email.utils.js";
import { isTransactionConflictError } from "#lib/prisma.utils.js";
import { signPurposeToken } from "#lib/purpose-token.utils.js";
import { revalidateWebCache } from "#lib/web-cache.utils.js";
import logger from "#lib/winston.utils.js";
import { authRepository } from "#modules/auth/auth.repository.js";
import { userRepository } from "#modules/users/user.repository.js";
import { markAccountClosed } from "#redis/closed-account.js";
import { describeError } from "#redis/redis.utils.js";
import { userRoom } from "#socket/socket.keys.js";
import { getIO } from "#socket/socket.server.js";

import { REOPEN_PATH } from "./account-privacy.constants.js";
import { accountPrivacyErrors } from "./account-privacy.errors.js";

const CLOSE_UNDERLYING_CONNECTION = true;

export type ClosureTiming = { resolvedAt: Date; reopenableUntil: Date | null };

export const sendReopenEmail = async (email: string, requestId: string): Promise<void> => {
  const reopenToken = signPurposeToken(
    { sub: requestId, purpose: TokenPurpose.ACCOUNT_REOPEN },
    `${ACCOUNT_REOPEN_WINDOW_DAYS}d`,
  );
  const reopenUrl = `${env.FRONTEND_URL}${REOPEN_PATH}?token=${reopenToken}`;
  const { subject, html } = accountClosedTemplate(reopenUrl, ACCOUNT_REOPEN_WINDOW_DAYS);

  const isDelivered = await sendEmail({
    to: email,
    subject,
    body: `Reopen your account within ${ACCOUNT_REOPEN_WINDOW_DAYS} days: ${reopenUrl}`,
    html,
  });
  if (!isDelivered) throw accountPrivacyErrors.closureEmailFailed();
};

const disconnectSockets = async (userId: string): Promise<void> => {
  try {
    await getIO().in(userRoom(userId)).disconnectSockets(CLOSE_UNDERLYING_CONNECTION);
  } catch (error) {
    logger.error(`Failed to disconnect closed account ${userId}: ${describeError(error)}`);
  }
};

export const commitClosure = async ({
  userId,
  hasReopenEmail,
  recordClosure,
}: {
  userId: string;
  hasReopenEmail: boolean;
  recordClosure: (tx: Prisma.TransactionClient, timing: ClosureTiming) => Promise<void>;
}): Promise<void> => {
  try {
    await prisma.$transaction(
      async (tx) => {
        const user = await userRepository.findById(userId, tx);
        const wasActive = user?.accountStatus === AccountStatus.ACTIVE;
        if (wasActive && !hasReopenEmail) throw accountPrivacyErrors.closureConflict();

        const resolvedAt = new Date();
        const reopenableUntil = wasActive ? addDays(resolvedAt, ACCOUNT_REOPEN_WINDOW_DAYS) : null;

        await recordClosure(tx, { resolvedAt, reopenableUntil });
        await userRepository.markClosed(userId, tx);
        await authRepository.deleteAllRefreshTokensForUser(userId, tx);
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
};

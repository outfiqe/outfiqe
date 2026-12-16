import { WEB_REVALIDATE_TAGS } from "@outfiqe/utils";

import { TokenPurpose } from "#constants/enums/auth.enum.js";
import { prisma } from "#db/prisma.js";
import { verifyPurposeToken } from "#lib/purpose-token.utils.js";
import { revalidateWebCache } from "#lib/web-cache.utils.js";
import logger from "#lib/winston.utils.js";
import { userRepository } from "#modules/users/user.repository.js";
import { clearAccountClosed } from "#redis/closed-account.js";
import { describeError } from "#redis/redis.utils.js";

import { sendAccountReopenedEmail } from "./account-closure.emails.js";
import { accountClosureRepository } from "./account-closure.repository.js";
import { accountPrivacyErrors } from "./account-privacy.errors.js";

const readClosureRequestId = (token: string): string => {
  try {
    const { sub, purpose } = verifyPurposeToken(token);
    if (purpose === TokenPurpose.ACCOUNT_REOPEN) return sub;
  } catch (error) {
    logger.warn(`Rejected an account reopen link: ${describeError(error)}`);
  }
  throw accountPrivacyErrors.reopenLinkInvalid();
};

export const accountReopenService = {
  async reopen(token: string): Promise<void> {
    const requestId = readClosureRequestId(token);

    const { userId, email } = await prisma.$transaction(async (tx) => {
      const reopenedUserId = await accountClosureRepository.markReopened(requestId, new Date(), tx);
      if (!reopenedUserId) throw accountPrivacyErrors.reopenLinkInvalid();

      const isReactivated = await userRepository.reactivateClosed(reopenedUserId, tx);
      if (!isReactivated) throw accountPrivacyErrors.reopenLinkInvalid();
      const reopenedUser = await userRepository.findById(reopenedUserId, tx);
      if (!reopenedUser) throw accountPrivacyErrors.reopenLinkInvalid();
      return { userId: reopenedUserId, email: reopenedUser.email };
    });

    await clearAccountClosed(userId);
    void revalidateWebCache([WEB_REVALIDATE_TAGS.peopleContent]);
    await sendAccountReopenedEmail(email, requestId);
    logger.info(`Account ${userId} reopened from closure request ${requestId}`);
  },
};

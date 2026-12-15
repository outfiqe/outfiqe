import { randomUUID } from "node:crypto";

import { prisma } from "#db/prisma.js";
import type { AccountClosureRequest } from "#generated/prisma/client.js";
import {
  AccountClosureSource,
  AccountClosureStatus,
  AccountStatus,
} from "#generated/prisma/enums.js";
import { generateOpaqueToken } from "#lib/opaque-token.utils.js";
import { userRepository } from "#modules/users/user.repository.js";
import type { UserRecord } from "#modules/users/user.types.js";

import { assertNothingOutstanding } from "./account-closure.blockers.js";
import { commitClosure } from "./account-closure.commit.js";
import { sendReopenEmailAfterClosure } from "./account-closure.emails.js";
import { accountClosureRepository } from "./account-closure.repository.js";
import { accountPrivacyErrors } from "./account-privacy.errors.js";

export const closeAccountImmediately = async (
  { id: userId, email }: Pick<UserRecord, "id" | "email">,
  reason: string | null,
): Promise<AccountClosureRequest> => {
  await assertNothingOutstanding(userId, prisma);

  const pending = await accountClosureRepository.findPendingForUser(userId);
  const requestId = pending?.id ?? randomUUID();

  const { reopenableUntil } = await commitClosure({
    userId,
    recordClosure: async (tx, timing) => {
      await assertNothingOutstanding(userId, tx);
      const user = await userRepository.findById(userId, tx);
      if (user?.accountStatus !== AccountStatus.ACTIVE) {
        throw accountPrivacyErrors.closureConflict();
      }

      const resolution = {
        ...timing,
        status: AccountClosureStatus.COMPLETED,
        resolvedById: userId,
        resolutionNote: null,
      };
      if (pending) {
        const wasPending = await accountClosureRepository.resolvePending(
          { id: requestId },
          resolution,
          tx,
        );
        if (!wasPending) throw accountPrivacyErrors.closureConflict();
        return;
      }
      await accountClosureRepository.create(
        {
          id: requestId,
          userId,
          source: AccountClosureSource.SELF_SERVICE,
          reason,
          confirmationCode: generateOpaqueToken(),
          ...resolution,
        },
        tx,
      );
    },
  });

  await sendReopenEmailAfterClosure(email, requestId, reopenableUntil);

  const closed = await accountClosureRepository.findLatestForUser(userId);
  if (!closed) throw accountPrivacyErrors.requestNotFound();
  return closed;
};

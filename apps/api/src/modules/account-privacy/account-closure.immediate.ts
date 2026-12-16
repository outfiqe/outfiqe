import { randomUUID } from "node:crypto";

import { prisma } from "#db/prisma.js";
import type { AccountClosureRequest } from "#generated/prisma/client.js";
import {
  AccountClosureSource,
  AccountClosureStatus,
  AccountStatus,
} from "#generated/prisma/enums.js";
import { generateOpaqueToken } from "#lib/opaque-token.utils.js";
import { auditLog } from "#modules/auth/auth.audit.js";
import { CLOSURE_REQUEST_VOID_REASON } from "#modules/commissions/commission.constants.js";
import { commissionRepository } from "#modules/commissions/commission.repository.js";
import { userRepository } from "#modules/users/user.repository.js";
import type { UserRecord } from "#modules/users/user.types.js";

import { assertNothingOutstanding } from "./account-closure.blockers.js";
import { commitClosure } from "./account-closure.commit.js";
import { sendReopenEmailAfterClosure } from "./account-closure.emails.js";
import { forfeitSmallBalance } from "./account-closure.forfeit.js";
import { accountClosureRepository } from "./account-closure.repository.js";
import { CLOSURE_FORFEIT_AUDIT_EVENT } from "./account-privacy.constants.js";
import { accountPrivacyErrors } from "./account-privacy.errors.js";

export const closeAccountImmediately = async (
  { id: userId, email }: Pick<UserRecord, "id" | "email">,
  {
    reason,
    shouldForfeitSmallBalance,
  }: { reason: string | null; shouldForfeitSmallBalance: boolean },
): Promise<AccountClosureRequest> => {
  if (!shouldForfeitSmallBalance) await assertNothingOutstanding(userId, prisma);

  const pending = await accountClosureRepository.findPendingForUser(userId);
  const requestId = pending?.id ?? randomUUID();

  const forfeit: { amount: number | null } = { amount: null };
  const { reopenableUntil } = await commitClosure({
    userId,
    recordClosure: async (tx, timing) => {
      if (shouldForfeitSmallBalance) forfeit.amount = await forfeitSmallBalance(userId, tx);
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
        ...(forfeit.amount === null
          ? {}
          : { forfeitedBalanceAmount: forfeit.amount, balanceForfeitedAt: timing.resolvedAt }),
      };
      if (pending) {
        await commissionRepository.voidHeldForClosureRequest(
          tx,
          requestId,
          CLOSURE_REQUEST_VOID_REASON,
        );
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

  if (forfeit.amount !== null) {
    auditLog("success", `Balance of ${forfeit.amount} forfeited at account closure`, {
      event: CLOSURE_FORFEIT_AUDIT_EVENT,
      userId,
    });
  }
  await sendReopenEmailAfterClosure(email, requestId, reopenableUntil);

  const closed = await accountClosureRepository.findLatestForUser(userId);
  if (!closed) throw accountPrivacyErrors.requestNotFound();
  return closed;
};

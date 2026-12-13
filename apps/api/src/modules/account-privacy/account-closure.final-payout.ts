import { prisma } from "#db/prisma.js";
import { Prisma } from "#generated/prisma/client.js";
import {
  AccountClosureStatus,
  WithdrawOwnerType,
  WithdrawRequestSource,
  WithdrawRequestStatus,
} from "#generated/prisma/enums.js";
import { isTransactionConflictError } from "#lib/prisma.utils.js";
import { bankAccountRepository } from "#modules/bank-accounts/bank-account.repository.js";
import { withdrawRepository } from "#modules/withdraw/withdraw.repository.js";
import type { WithdrawRequestView } from "#modules/withdraw/withdraw.types.js";
import { toWithdrawRequestView } from "#modules/withdraw/withdraw.utils.js";

import { findClosureMoney } from "./account-closure.money.js";
import { accountClosureRepository } from "./account-closure.repository.js";
import { accountPrivacyErrors } from "./account-privacy.errors.js";

const NOTHING_OUTSTANDING = 0;

export const createFinalPayout = async (
  requestId: string,
): Promise<{
  userId: string;
  withdrawRequest: WithdrawRequestView;
}> => {
  try {
    return await prisma.$transaction(
      async (tx) => {
        const closureRequest = await accountClosureRepository.findById(requestId, tx);
        if (!closureRequest) throw accountPrivacyErrors.requestNotFound();
        if (closureRequest.status !== AccountClosureStatus.PENDING) {
          throw accountPrivacyErrors.requestAlreadyResolved();
        }

        const { id: userId } = closureRequest.user;
        const { unavailableEarningCount, openWithdrawalCount, payableBalance } =
          await findClosureMoney(userId, tx);
        if (unavailableEarningCount > NOTHING_OUTSTANDING) {
          throw accountPrivacyErrors.finalPayoutEarningsPending();
        }
        if (openWithdrawalCount > NOTHING_OUTSTANDING) {
          throw accountPrivacyErrors.finalPayoutWithdrawalOpen();
        }
        if (payableBalance <= NOTHING_OUTSTANDING)
          throw accountPrivacyErrors.finalPayoutNoBalance();

        const payoutAccount = await bankAccountRepository.findPayoutAccountForUser(userId, tx);
        if (!payoutAccount) throw accountPrivacyErrors.finalPayoutNoBankAccount();

        const policy = await withdrawRepository.getOrCreateActivePolicy(
          WithdrawOwnerType.CREATOR,
          tx,
        );
        const withdrawRequest = await withdrawRepository.create(tx, {
          owner: { ownerType: WithdrawOwnerType.CREATOR, creatorId: userId },
          requestedById: userId,
          bankAccountId: payoutAccount.id,
          amount: payableBalance,
          policyId: policy.id,
          status: WithdrawRequestStatus.PENDING,
          requiresSecondSignOff: false,
          source: WithdrawRequestSource.ACCOUNT_CLOSURE,
        });
        return { userId, withdrawRequest: toWithdrawRequestView(withdrawRequest) };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
  } catch (error) {
    if (isTransactionConflictError(error)) throw accountPrivacyErrors.finalPayoutConflict();
    throw error;
  }
};

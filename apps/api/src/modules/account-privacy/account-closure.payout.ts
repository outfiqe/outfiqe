import { prisma } from "#db/prisma.js";
import { Prisma } from "#generated/prisma/client.js";
import { WithdrawRequestSource, WithdrawRequestStatus } from "#generated/prisma/enums.js";
import { isTransactionConflictError } from "#lib/prisma.utils.js";
import logger from "#lib/winston.utils.js";
import { emailOpsAboutWithdrawRequest } from "#modules/withdraw/requests/request.service.js";
import { getAvailableLedgerBalance } from "#modules/withdraw/withdraw.balance.js";
import { withdrawRepository } from "#modules/withdraw/withdraw.repository.js";
import type { OwnerContext } from "#modules/withdraw/withdraw.types.js";
import { describeError } from "#redis/redis.utils.js";

import { isMoneyOwed } from "./account-closure.payout-account.js";
import { accountClosureRepository } from "./account-closure.repository.js";
import { CLOSURE_PAYOUT_SWEEP_BATCH_SIZE } from "./account-privacy.constants.js";
import { closurePayoutNoticeService } from "./closure-payout-notice.js";

const NOTHING_PAYABLE = 0;

type DuePayoutRequest = { id: string; userId: string; payoutBankAccountId: string | null };

type PayoutOutcome =
  | { kind: "CREATED"; withdrawRequestId: string; bankAccountId: string; amount: number }
  | { kind: "BLOCKED" | "WAITING" | "NOTHING_DUE" | "SETTLED" };

const createPayoutRequest = (request: DuePayoutRequest): Promise<PayoutOutcome> =>
  prisma.$transaction(
    async (tx): Promise<PayoutOutcome> => {
      const { id, userId, payoutBankAccountId } = request;
      const owner: OwnerContext = { ownerType: "CREATOR", creatorId: userId };

      const bankAccount = payoutBankAccountId
        ? await tx.bankAccount.findFirst({
            where: { id: payoutBankAccountId, userId, isVerified: true },
            select: { id: true },
          })
        : null;
      if (!bankAccount) {
        await accountClosureRepository.markPayoutBlocked(userId, tx);
        return { kind: "BLOCKED" };
      }

      if (await withdrawRepository.hasOpenClosureRequest(userId, tx)) return { kind: "WAITING" };

      const [ledgerAvailable, reserved] = await Promise.all([
        getAvailableLedgerBalance(owner, tx),
        withdrawRepository.sumReservedAmount(owner, tx),
      ]);
      const payableAmount = ledgerAvailable - reserved;
      if (payableAmount <= NOTHING_PAYABLE) {
        if (await isMoneyOwed(userId, tx)) return { kind: "NOTHING_DUE" };
        await accountClosureRepository.markPayoutSettled(id, tx);
        return { kind: "SETTLED" };
      }

      const policy = await withdrawRepository.getOrCreateActivePolicy("CREATOR", tx);
      const { id: withdrawRequestId } = await withdrawRepository.create(tx, {
        owner,
        requestedById: userId,
        bankAccountId: bankAccount.id,
        amount: payableAmount,
        policyId: policy.id,
        status: WithdrawRequestStatus.PENDING,
        requiresSecondSignOff: false,
        source: WithdrawRequestSource.ACCOUNT_CLOSURE,
      });
      return {
        kind: "CREATED",
        withdrawRequestId,
        bankAccountId: bankAccount.id,
        amount: payableAmount,
      };
    },
    { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
  );

const processDuePayout = async (request: DuePayoutRequest): Promise<void> => {
  try {
    const outcome = await createPayoutRequest(request);
    if (outcome.kind === "CREATED") {
      await closurePayoutNoticeService.notifyCreated({
        id: outcome.withdrawRequestId,
        creatorId: request.userId,
        bankAccountId: outcome.bankAccountId,
        amount: outcome.amount,
      });
      await emailOpsAboutWithdrawRequest(
        { ownerType: "CREATOR", creatorId: request.userId },
        { ownerType: "CREATOR", amount: outcome.amount },
      );
    }
  } catch (error) {
    if (isTransactionConflictError(error)) return;
    logger.error(`Closure payout failed for account ${request.userId}: ${describeError(error)}`);
  }
};

export const accountClosurePayoutService = {
  async createDuePayouts(now: Date = new Date()): Promise<void> {
    let cursor: string | undefined;
    for (;;) {
      const batch = await accountClosureRepository.listDueForPayout({
        now,
        cursor,
        take: CLOSURE_PAYOUT_SWEEP_BATCH_SIZE,
      });
      for (const request of batch) await processDuePayout(request);
      if (batch.length < CLOSURE_PAYOUT_SWEEP_BATCH_SIZE) return;
      cursor = batch.at(-1)?.id;
    }
  },

  async blockPayout(userId: string): Promise<void> {
    await accountClosureRepository.markPayoutBlocked(userId);
  },
};

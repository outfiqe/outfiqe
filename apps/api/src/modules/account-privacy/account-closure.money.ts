import { WithdrawOwnerType } from "#generated/prisma/enums.js";
import { commissionRepository } from "#modules/commissions/commission.repository.js";
import { logisticsRiderPayRepository } from "#modules/logistics/rider-pay/rider-pay.repository.js";
import { getPayableBalance } from "#modules/withdraw/withdraw.balance.js";
import { withdrawRepository } from "#modules/withdraw/withdraw.repository.js";
import type { DbClient } from "#types/db.types.js";

import { isSmallBalance } from "./account-privacy.utils.js";

const NOTHING_OUTSTANDING = 0;

export type ClosureMoney = {
  unavailableEarningCount: number;
  openWithdrawalCount: number;
  payableBalance: number;
};

export const findClosureMoney = async (userId: string, client: DbClient): Promise<ClosureMoney> => {
  const [
    unavailableCommissionCount,
    pendingRiderEarningCount,
    openWithdrawalCount,
    payableBalance,
  ] = await Promise.all([
    commissionRepository.countUnavailableForCreator(userId, client),
    logisticsRiderPayRepository.countPendingForUser(userId, client),
    withdrawRepository.countOpenForCreator(userId, client),
    getPayableBalance({ ownerType: WithdrawOwnerType.CREATOR, creatorId: userId }, client),
  ]);
  return {
    unavailableEarningCount: unavailableCommissionCount + pendingRiderEarningCount,
    openWithdrawalCount,
    payableBalance,
  };
};

export type SmallBalance = { amount: number; minimumWithdrawal: number };

export const findSmallBalance = async (
  money: ClosureMoney,
  client: DbClient,
): Promise<SmallBalance | null> => {
  const { unavailableEarningCount, openWithdrawalCount, payableBalance } = money;
  const hasOtherMoneyBlocker =
    unavailableEarningCount > NOTHING_OUTSTANDING || openWithdrawalCount > NOTHING_OUTSTANDING;
  if (hasOtherMoneyBlocker || payableBalance <= NOTHING_OUTSTANDING) return null;

  const { minAmount } = await withdrawRepository.getOrCreateActivePolicy(
    WithdrawOwnerType.CREATOR,
    client,
  );
  return isSmallBalance(payableBalance, minAmount)
    ? { amount: payableBalance, minimumWithdrawal: minAmount }
    : null;
};

export const sumForfeitableBalance = async (userId: string, client: DbClient): Promise<number> => {
  const [availableCommissionAmount, availableRiderAmount] = await Promise.all([
    commissionRepository.sumAvailableForCreator(userId, client),
    logisticsRiderPayRepository.sumAvailableForUser(userId, client),
  ]);
  return availableCommissionAmount + availableRiderAmount;
};

import type {
  AccountClosureBlocker,
  AccountClosureRoute,
  AccountClosureSmallBalance,
} from "@outfiqe/types";

import { RETURN_WINDOW_MS } from "#constants/settlement.constants.js";
import { LogisticsAlertType, OrderRefundStatus } from "#generated/prisma/enums.js";
import { bankAccountRepository } from "#modules/bank-accounts/bank-account.repository.js";
import { logisticsRiderPayRepository } from "#modules/logistics/rider-pay/rider-pay.repository.js";
import type { DbClient } from "#types/db.types.js";

import { findBrandClosureOutstanding } from "./account-closure.brand.js";
import {
  type ClosureMoney,
  findClosureMoney,
  findSmallBalance,
  sumForfeitableBalance,
} from "./account-closure.money.js";
import {
  ERASURE_BLOCKING_CLOSURE_BLOCKERS,
  OPEN_ORDER_STATUSES,
  OPEN_OUTFIT_OFFER_STATUSES,
} from "./account-privacy.constants.js";
import { accountPrivacyErrors } from "./account-privacy.errors.js";
import { toClosureBlockers } from "./account-privacy.utils.js";

const NO_BLOCKERS = 0;
const BANK_ACCOUNT_MISSING = 1;

const countOutstanding = async (
  userId: string,
  client: DbClient,
): Promise<{ outstanding: Record<AccountClosureBlocker, number>; money: ClosureMoney }> => {
  const openOrders = await client.order.count({
    where: { userId, fulfilmentStatus: { in: OPEN_ORDER_STATUSES } },
  });
  const returnWindowStart = new Date(Date.now() - RETURN_WINDOW_MS);
  const recentDeliveries = await client.order.count({
    where: {
      userId,
      OR: [
        { deliveredAt: { gt: returnWindowStart } },
        { fulfilmentGroups: { some: { deliveredAt: { gt: returnWindowStart } } } },
      ],
    },
  });
  const unsettledRefunds = await client.orderRefund.count({
    where: { order: { userId }, status: { not: OrderRefundStatus.SUCCEEDED } },
  });
  const ordersOwedARefund = await client.order.count({
    where: { userId, needsManualRefund: true, refunds: { none: {} } },
  });
  const openDeliveryDisputes = await client.logisticsAlert.count({
    where: {
      alertType: LogisticsAlertType.DELIVERY_DISPUTED,
      resolvedAt: null,
      order: { userId },
    },
  });
  const openOutfitOffers = await client.outfitOffer.count({
    where: { creatorId: userId, status: { in: OPEN_OUTFIT_OFFER_STATUSES } },
  });

  const activeDeliveryTasks = await logisticsRiderPayRepository.countOpenTasksForUser(
    userId,
    client,
  );
  const money = await findClosureMoney(userId, client);
  const brandOutstanding = await findBrandClosureOutstanding(userId, client);

  const outstanding = {
    OPEN_ORDERS: openOrders,
    RECENT_DELIVERIES: recentDeliveries,
    UNSETTLED_REFUNDS: unsettledRefunds + ordersOwedARefund,
    OPEN_DELIVERY_DISPUTES: openDeliveryDisputes,
    OPEN_OUTFIT_OFFERS: openOutfitOffers,
    EARNINGS_PENDING: money.unavailableEarningCount,
    WITHDRAWAL_IN_PROGRESS: money.openWithdrawalCount,
    BALANCE_TO_WITHDRAW: money.payableBalance,
    ACTIVE_DELIVERY_TASKS: activeDeliveryTasks,
    BANK_ACCOUNT_NEEDED: NO_BLOCKERS,
    ...brandOutstanding,
  };
  return { outstanding, money };
};

export const assertNothingOutstanding = async (userId: string, client: DbClient): Promise<void> => {
  const { outstanding } = await countOutstanding(userId, client);
  const blockers = toClosureBlockers(outstanding);
  if (blockers.length > NO_BLOCKERS) throw accountPrivacyErrors.closureBlocked(blockers);
};

export const findErasureBlockers = async (
  userId: string,
  client: DbClient,
): Promise<AccountClosureBlocker[]> => {
  const { outstanding } = await countOutstanding(userId, client);
  return toClosureBlockers(outstanding).filter((blocker) =>
    ERASURE_BLOCKING_CLOSURE_BLOCKERS.includes(blocker),
  );
};

export type SelfServiceClosureAssessment = {
  closureRoute: AccountClosureRoute;
  smallBalance: AccountClosureSmallBalance | null;
  blockers: AccountClosureBlocker[];
};

export const assessSelfServiceClosure = async (
  userId: string,
  client: DbClient,
): Promise<SelfServiceClosureAssessment> => {
  const { outstanding, money } = await countOutstanding(userId, client);
  const smallBalance = await findSmallBalance(money, client);
  if (smallBalance === null) {
    return {
      closureRoute: "IMMEDIATE",
      smallBalance: null,
      blockers: toClosureBlockers(outstanding),
    };
  }

  const payoutAccount = await bankAccountRepository.findPayoutAccountForUser(userId, client);
  const forfeitableBalance = await sumForfeitableBalance(userId, client);
  return {
    closureRoute: "STAFF_REVIEW",
    smallBalance: { ...smallBalance, canForfeit: forfeitableBalance === smallBalance.amount },
    blockers: toClosureBlockers({
      ...outstanding,
      BALANCE_TO_WITHDRAW: NO_BLOCKERS,
      BANK_ACCOUNT_NEEDED: payoutAccount ? NO_BLOCKERS : BANK_ACCOUNT_MISSING,
    }),
  };
};

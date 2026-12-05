import type { AccountClosureBlocker } from "@outfiqe/types";

import { RETURN_WINDOW_MS } from "#constants/settlement.constants.js";
import {
  LogisticsAlertType,
  OrderRefundStatus,
  OutfitOfferPayoutStatus,
} from "#generated/prisma/enums.js";
import { getAvailableLedgerBalance } from "#modules/withdraw/withdraw.balance.js";
import { RESERVED_WITHDRAW_STATUSES } from "#modules/withdraw/withdraw.constants.js";
import type { DbClient } from "#types/db.types.js";

import {
  OPEN_ORDER_STATUSES,
  OPEN_OUTFIT_OFFER_STATUSES,
  UNPAID_COMMISSION_STATUSES,
} from "./account-privacy.constants.js";
import { accountPrivacyErrors } from "./account-privacy.errors.js";
import { toClosureBlockers } from "./account-privacy.utils.js";

export const findClosureBlockers = async (
  userId: string,
  client: DbClient,
): Promise<AccountClosureBlocker[]> => {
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
  const unpaidCommissions = await client.creatorCommission.count({
    where: { creatorId: userId, status: { in: UNPAID_COMMISSION_STATUSES } },
  });
  const openOutfitOffers = await client.outfitOffer.count({
    where: { creatorId: userId, status: { in: OPEN_OUTFIT_OFFER_STATUSES } },
  });
  const unpaidOfferPayouts = await client.outfitOffer.count({
    where: { creatorId: userId, payoutStatus: OutfitOfferPayoutStatus.AVAILABLE },
  });
  const openWithdrawRequests = await client.withdrawRequest.count({
    where: { creatorId: userId, status: { in: RESERVED_WITHDRAW_STATUSES } },
  });
  const availableBalance = await getAvailableLedgerBalance(
    { ownerType: "CREATOR", creatorId: userId },
    client,
  );

  return toClosureBlockers({
    OPEN_ORDERS: openOrders,
    RECENT_DELIVERIES: recentDeliveries,
    UNSETTLED_REFUNDS: unsettledRefunds + ordersOwedARefund,
    OPEN_DELIVERY_DISPUTES: openDeliveryDisputes,
    UNPAID_COMMISSIONS: unpaidCommissions,
    OPEN_OUTFIT_OFFERS: openOutfitOffers,
    UNPAID_OFFER_PAYOUTS: unpaidOfferPayouts,
    OPEN_WITHDRAW_REQUESTS: openWithdrawRequests,
    AVAILABLE_BALANCE: availableBalance,
  });
};

export const assertNothingOutstanding = async (userId: string, client: DbClient): Promise<void> => {
  const blockers = await findClosureBlockers(userId, client);
  if (blockers.length > 0) throw accountPrivacyErrors.closureBlocked(blockers);
};

import type { AccountClosureBlocker } from "@outfiqe/types";

import { RETURN_WINDOW_MS } from "#constants/settlement.constants.js";
import { LogisticsAlertType, OrderRefundStatus } from "#generated/prisma/enums.js";
import type { DbClient } from "#types/db.types.js";

import { OPEN_ORDER_STATUSES, OPEN_OUTFIT_OFFER_STATUSES } from "./account-privacy.constants.js";
import { accountPrivacyErrors } from "./account-privacy.errors.js";
import { toClosureBlockers } from "./account-privacy.utils.js";

const NO_BLOCKERS = 0;

const findClosureBlockers = async (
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
  const openOutfitOffers = await client.outfitOffer.count({
    where: { creatorId: userId, status: { in: OPEN_OUTFIT_OFFER_STATUSES } },
  });

  return toClosureBlockers({
    OPEN_ORDERS: openOrders,
    RECENT_DELIVERIES: recentDeliveries,
    UNSETTLED_REFUNDS: unsettledRefunds + ordersOwedARefund,
    OPEN_DELIVERY_DISPUTES: openDeliveryDisputes,
    OPEN_OUTFIT_OFFERS: openOutfitOffers,
  });
};

export const assertNothingOutstanding = async (userId: string, client: DbClient): Promise<void> => {
  const blockers = await findClosureBlockers(userId, client);
  if (blockers.length > NO_BLOCKERS) throw accountPrivacyErrors.closureBlocked(blockers);
};

import type { AccountClosureBlocker } from "@outfiqe/types";

import { RETURN_WINDOW_MS } from "#constants/settlement.constants.js";
import { LogisticsAlertType, OrderRefundStatus } from "#generated/prisma/enums.js";
import type { DbClient } from "#types/db.types.js";

import { isMoneyOwed, resolvePayoutAccountId } from "./account-closure.payout-account.js";
import { OPEN_ORDER_STATUSES, OPEN_OUTFIT_OFFER_STATUSES } from "./account-privacy.constants.js";
import { accountPrivacyErrors } from "./account-privacy.errors.js";
import { toClosureBlockers } from "./account-privacy.utils.js";

type ClosureClearance = { blockers: AccountClosureBlocker[]; payoutBankAccountId: string | null };

const NO_BLOCKERS = 0;

const findClosureClearance = async (
  userId: string,
  chosenPayoutAccountId: string | undefined,
  client: DbClient,
): Promise<ClosureClearance> => {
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
  const payoutBankAccountId = await resolvePayoutAccountId(userId, chosenPayoutAccountId, client);
  const lacksPayoutAccount = !payoutBankAccountId && (await isMoneyOwed(userId, client));

  const blockers = toClosureBlockers({
    OPEN_ORDERS: openOrders,
    RECENT_DELIVERIES: recentDeliveries,
    UNSETTLED_REFUNDS: unsettledRefunds + ordersOwedARefund,
    OPEN_DELIVERY_DISPUTES: openDeliveryDisputes,
    OPEN_OUTFIT_OFFERS: openOutfitOffers,
    PAYOUT_ACCOUNT_NEEDED: Number(lacksPayoutAccount),
  });
  return { blockers, payoutBankAccountId };
};

export const assertNothingOutstanding = async (
  userId: string,
  client: DbClient,
  chosenPayoutAccountId?: string,
): Promise<string | null> => {
  const { blockers, payoutBankAccountId } = await findClosureClearance(
    userId,
    chosenPayoutAccountId,
    client,
  );
  if (blockers.length > NO_BLOCKERS) throw accountPrivacyErrors.closureBlocked(blockers);
  return payoutBankAccountId;
};

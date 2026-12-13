import { OutfitOfferPayoutStatus } from "#generated/prisma/enums.js";
import { getAvailableLedgerBalance } from "#modules/withdraw/withdraw.balance.js";
import { RESERVED_WITHDRAW_STATUSES } from "#modules/withdraw/withdraw.constants.js";
import type { DbClient } from "#types/db.types.js";

import { UNPAID_COMMISSION_STATUSES } from "./account-privacy.constants.js";

const NOTHING_OWED = 0;

export const isMoneyOwed = async (userId: string, client: DbClient): Promise<boolean> => {
  const unpaidCommissions = await client.creatorCommission.count({
    where: { creatorId: userId, status: { in: UNPAID_COMMISSION_STATUSES } },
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
  return (
    unpaidCommissions + unpaidOfferPayouts + openWithdrawRequests + availableBalance > NOTHING_OWED
  );
};

import { commissionRepository } from "#modules/commissions/commission.repository.js";
import { logisticsRiderPayRepository } from "#modules/logistics/rider-pay/rider-pay.repository.js";
import type { DbClient } from "#types/db.types.js";

import {
  findClosureMoney,
  findSmallBalance,
  sumForfeitableBalance,
} from "./account-closure.money.js";
import { CLOSURE_FORFEIT_VOID_REASON } from "./account-privacy.constants.js";
import { accountPrivacyErrors } from "./account-privacy.errors.js";

export const forfeitSmallBalance = async (userId: string, client: DbClient): Promise<number> => {
  const money = await findClosureMoney(userId, client);
  const smallBalance = await findSmallBalance(money, client);
  if (smallBalance === null) throw accountPrivacyErrors.smallBalanceNotForfeitable();

  const forfeitableBalance = await sumForfeitableBalance(userId, client);
  if (forfeitableBalance !== smallBalance.amount) {
    throw accountPrivacyErrors.smallBalanceNotForfeitable();
  }

  await commissionRepository.voidAvailableForCreator(client, userId, CLOSURE_FORFEIT_VOID_REASON);
  await logisticsRiderPayRepository.voidAvailableForUser(client, userId, {
    voidedById: userId,
    voidReason: CLOSURE_FORFEIT_VOID_REASON,
  });
  return smallBalance.amount;
};

import type { ClosurePayoutAccountView } from "@outfiqe/types";

import { OutfitOfferPayoutStatus } from "#generated/prisma/enums.js";
import { getAvailableLedgerBalance } from "#modules/withdraw/withdraw.balance.js";
import { RESERVED_WITHDRAW_STATUSES } from "#modules/withdraw/withdraw.constants.js";
import type { DbClient } from "#types/db.types.js";

import { UNPAID_COMMISSION_STATUSES } from "./account-privacy.constants.js";

const NOTHING_OWED = 0;
const SINGLE_ACCOUNT = 1;

const verifiedAccountsWhere = (userId: string, chosenAccountId?: string) => ({
  userId,
  isVerified: true,
  ...(chosenAccountId ? { id: chosenAccountId } : {}),
});

export const resolvePayoutAccountId = async (
  userId: string,
  chosenAccountId: string | undefined,
  client: DbClient,
): Promise<string | null> => {
  const [account] = await client.bankAccount.findMany({
    where: verifiedAccountsWhere(userId, chosenAccountId),
    orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }],
    select: { id: true },
    take: SINGLE_ACCOUNT,
  });
  return account?.id ?? null;
};

export const listPayoutAccounts = async (
  userId: string,
  client: DbClient,
): Promise<ClosurePayoutAccountView[]> => {
  const accounts = await client.bankAccount.findMany({
    where: verifiedAccountsWhere(userId),
    orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }],
    select: {
      id: true,
      accountNumberLast4: true,
      isDefault: true,
      bank: { select: { name: true } },
    },
  });
  return accounts.map(({ id, accountNumberLast4, isDefault, bank }) => ({
    id,
    bankName: bank.name,
    accountNumberLast4,
    isDefault,
  }));
};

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

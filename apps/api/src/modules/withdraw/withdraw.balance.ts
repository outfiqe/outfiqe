import { prisma } from "#db/prisma.js";
import {
  BrandPayoutStatus,
  CommissionStatus,
  OutfitOfferPayoutStatus,
} from "#generated/prisma/enums.js";
import { brandPayoutRepository } from "#modules/brand-payouts/brand-payout.repository.js";
import { commissionRepository } from "#modules/commissions/commission.repository.js";
import { logisticsRiderPayRepository } from "#modules/logistics/rider-pay/rider-pay.repository.js";
import { outfitOfferRepository } from "#modules/outfit-offers/outfit-offer.repository.js";
import type { DbClient } from "#types/db.types.js";

import { withdrawRepository } from "./withdraw.repository.js";
import type { OwnerContext } from "./withdraw.types.js";

const NO_BALANCE = 0;

const sumAvailableLedgerRows = async (owner: OwnerContext, client: DbClient): Promise<number> => {
  if (owner.ownerType === "CREATOR") {
    const [availableCommissionAmount, offerPayoutSums, availableRiderEarnings] = await Promise.all([
      commissionRepository.sumAvailableForCreator(owner.creatorId, client),
      outfitOfferRepository.sumPayoutsByStatusForCreator(owner.creatorId, client),
      logisticsRiderPayRepository.sumAvailableForUser(owner.creatorId, client),
    ]);
    return (
      availableCommissionAmount +
      (offerPayoutSums[OutfitOfferPayoutStatus.AVAILABLE] ?? 0) +
      availableRiderEarnings
    );
  }
  const [payoutSums, buildCommissionSums] = await Promise.all([
    brandPayoutRepository.sumByStatusForBrand(owner.brandId, client),
    commissionRepository.sumByStatusForBrand(owner.brandId, client),
  ]);
  return (
    (payoutSums[BrandPayoutStatus.AVAILABLE] ?? 0) +
    (buildCommissionSums[CommissionStatus.AVAILABLE] ?? 0)
  );
};

export const getAvailableLedgerBalance = async (
  owner: OwnerContext,
  client: DbClient = prisma,
): Promise<number> => {
  const [availableRowTotal, unspentClaimedAmount] = await Promise.all([
    sumAvailableLedgerRows(owner, client),
    withdrawRepository.sumUnspentClaimedAmount(owner, client),
  ]);
  return availableRowTotal + unspentClaimedAmount;
};

export const getPayableBalance = async (
  owner: OwnerContext,
  client: DbClient = prisma,
): Promise<number> => {
  const [ledgerAvailable, reserved] = await Promise.all([
    getAvailableLedgerBalance(owner, client),
    withdrawRepository.sumReservedAmount(owner, client),
  ]);
  return Math.max(NO_BALANCE, ledgerAvailable - reserved);
};

export const getPayableCreatorBalances = async (
  creatorIds: string[],
  client: DbClient = prisma,
): Promise<Map<string, number>> => {
  if (creatorIds.length === NO_BALANCE) return new Map();
  const [commissionSums, offerSums, riderSums, withdrawTotals] = await Promise.all([
    commissionRepository.sumAvailableForCreators(creatorIds, client),
    outfitOfferRepository.sumAvailablePayoutsForCreators(creatorIds, client),
    logisticsRiderPayRepository.sumAvailableForUsers(creatorIds, client),
    withdrawRepository.sumReservedAndUnspentClaimedForCreators(creatorIds, client),
  ]);
  return new Map(
    creatorIds.map((creatorId) => {
      const { reserved, unspentClaimed } = withdrawTotals.get(creatorId) ?? {
        reserved: NO_BALANCE,
        unspentClaimed: NO_BALANCE,
      };
      const ledgerAvailable =
        (commissionSums.get(creatorId) ?? NO_BALANCE) +
        (offerSums.get(creatorId) ?? NO_BALANCE) +
        (riderSums.get(creatorId) ?? NO_BALANCE) +
        unspentClaimed;
      return [creatorId, Math.max(NO_BALANCE, ledgerAvailable - reserved)];
    }),
  );
};

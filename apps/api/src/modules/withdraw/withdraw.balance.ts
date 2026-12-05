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

const sumAvailableLedgerRows = async (owner: OwnerContext, client: DbClient): Promise<number> => {
  if (owner.ownerType === "CREATOR") {
    const [commissionSums, offerPayoutSums, availableRiderEarnings] = await Promise.all([
      commissionRepository.sumByStatusForCreator(owner.creatorId, client),
      outfitOfferRepository.sumPayoutsByStatusForCreator(owner.creatorId, client),
      logisticsRiderPayRepository.sumAvailableForUser(owner.creatorId, client),
    ]);
    return (
      (commissionSums[CommissionStatus.AVAILABLE] ?? 0) +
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

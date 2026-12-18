import { HTTP_STATUS } from "#constants/http.constants.js";
import type { Prisma } from "#generated/prisma/client.js";
import { CommissionStatus, PaymentMethod } from "#generated/prisma/enums.js";
import { AppError } from "#middlewares/error-handler.js";
import { accountClosureRepository } from "#modules/account-privacy/account-closure.repository.js";
import { brandPayoutRepository } from "#modules/brand-payouts/brand-payout.repository.js";
import {
  computeGatewayFee,
  computePlatformFeeForLine,
} from "#modules/brand-payouts/brand-payout.utils.js";
import {
  CLOSURE_REVIEW_HOLD_REASON,
  CREATOR_ACCOUNT_CLOSED_VOID_REASON,
} from "#modules/commissions/commission.constants.js";
import { commissionRepository } from "#modules/commissions/commission.repository.js";
import type { CommissionShare } from "#modules/commissions/commission.types.js";
import { userRepository } from "#modules/users/user.repository.js";

import { toCommissionClickReference } from "../order.attribution.utils.js";
import type {
  CheckoutLineAttributions,
  CheckoutSettlementTerms,
  CreatedCreatorCommission,
  PricedCheckoutLine,
} from "./checkout.types.js";

export const loadCheckoutSettlementTerms = async (
  paymentMethod: PaymentMethod,
  distinctBrandIds: string[],
  orderPlacedAt: Date,
): Promise<CheckoutSettlementTerms> => {
  const commissionRule = await brandPayoutRepository.findActiveRuleWithTiers();
  if (!commissionRule) {
    throw new AppError(
      "COMMISSION_RULE_NOT_CONFIGURED",
      "Checkout isn't available right now. Please try again shortly.",
      HTTP_STATUS.SERVICE_UNAVAILABLE,
    );
  }

  const gatewayFeeRate =
    paymentMethod === PaymentMethod.COD
      ? null
      : await brandPayoutRepository.findActiveGatewayFeeRate(paymentMethod);

  const exemptBrandIds = await brandPayoutRepository.findActiveExemptBrandIds(
    distinctBrandIds,
    orderPlacedAt,
  );

  return { commissionRule, gatewayFeeRate, exemptBrandIds };
};

const listCommissionCreatorIds = (commissionSharesByLine: CommissionShare[][]): string[] => [
  ...new Set(
    commissionSharesByLine
      .flat()
      .flatMap((share) => ("creatorId" in share ? [share.creatorId] : [])),
  ),
];

type RecordItemSettlementsInput = {
  orderItems: { id: string }[];
  pricedLines: PricedCheckoutLine[];
  paymentMethod: PaymentMethod;
  settlementTerms: CheckoutSettlementTerms;
  lineAttributions: CheckoutLineAttributions;
};

export const recordItemPayoutsAndCommissions = async (
  tx: Prisma.TransactionClient,
  {
    orderItems,
    pricedLines,
    paymentMethod,
    settlementTerms: { commissionRule, gatewayFeeRate, exemptBrandIds },
    lineAttributions: { attributions, tiers, commissionSharesByLine },
  }: RecordItemSettlementsInput,
): Promise<CreatedCreatorCommission[]> => {
  const createdCommissions: CreatedCreatorCommission[] = [];
  const commissionCreatorIds = listCommissionCreatorIds(commissionSharesByLine);
  const closedCreatorIds = await userRepository.findClosedAccountIds(commissionCreatorIds, tx);
  const closureRequestIdByCreatorId = await accountClosureRepository.findPendingRequestIdsByUserId(
    commissionCreatorIds,
    tx,
  );

  for (const [index, orderItem] of orderItems.entries()) {
    const line = pricedLines[index];
    if (line) {
      const grossAmount = line.unitPrice * line.qty;
      const isExemptBrand = exemptBrandIds.has(line.brandId);
      const { fee: platformFee, tierId: platformCommissionTierId } = isExemptBrand
        ? { fee: 0, tierId: null }
        : computePlatformFeeForLine(line.unitPrice, line.qty, commissionRule);
      const gatewayFee = computeGatewayFee(grossAmount, paymentMethod, gatewayFeeRate);

      await brandPayoutRepository.createPending(tx, {
        orderItemId: orderItem.id,
        brandId: line.brandId,
        commissionRuleId: commissionRule.id,
        platformCommissionTierId,
        grossAmount,
        platformFee,
        gatewayFee,
        netAmount: grossAmount - platformFee,
      });
    }

    const attribution = attributions[index];
    const tier = tiers[index];
    if (!attribution || !tier) continue;

    const clickReference = toCommissionClickReference(attribution);
    for (const share of commissionSharesByLine[index] ?? []) {
      const isCreatorClosed = "creatorId" in share && closedCreatorIds.has(share.creatorId);
      const heldForClosureRequestId =
        "creatorId" in share ? closureRequestIdByCreatorId.get(share.creatorId) : undefined;
      await commissionRepository.createPending(tx, {
        ...share,
        ...clickReference,
        orderItemId: orderItem.id,
        source: attribution.source,
        tierId: tier.id,
        ...(isCreatorClosed
          ? {
              status: CommissionStatus.VOIDED,
              voidedReason: CREATOR_ACCOUNT_CLOSED_VOID_REASON,
            }
          : {}),
        ...(heldForClosureRequestId && !isCreatorClosed
          ? {
              heldAt: new Date(),
              heldReason: CLOSURE_REVIEW_HOLD_REASON,
              heldForClosureRequestId,
            }
          : {}),
      });
      if ("creatorId" in share && !isCreatorClosed) {
        createdCommissions.push({
          creatorId: share.creatorId,
          orderItemId: orderItem.id,
          amount: share.amount,
        });
      }
    }
  }

  return createdCommissions;
};

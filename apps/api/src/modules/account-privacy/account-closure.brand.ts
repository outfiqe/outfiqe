import { RETURN_WINDOW_MS } from "#constants/settlement.constants.js";
import { Prisma } from "#generated/prisma/client.js";
import {
  AccountStatus,
  BrandRole,
  LogisticsAlertType,
  OrderRefundStatus,
  WithdrawOwnerType,
} from "#generated/prisma/enums.js";
import { brandPayoutRepository } from "#modules/brand-payouts/brand-payout.repository.js";
import { commissionRepository } from "#modules/commissions/commission.repository.js";
import { getPayableBalance } from "#modules/withdraw/withdraw.balance.js";
import { withdrawRepository } from "#modules/withdraw/withdraw.repository.js";
import type { DbClient } from "#types/db.types.js";

import { OPEN_ORDER_STATUSES } from "./account-privacy.constants.js";
import { accountPrivacyErrors } from "./account-privacy.errors.js";

const NO_OUTSTANDING = 0;

export type BrandClosureOutstanding = {
  BRAND_ORDERS_OPEN: number;
  BRAND_EARNINGS_PENDING: number;
  BRAND_BALANCE_TO_WITHDRAW: number;
  BRAND_WITHDRAWAL_IN_PROGRESS: number;
};

export const NO_BRAND_CLOSURE_OUTSTANDING: BrandClosureOutstanding = {
  BRAND_ORDERS_OPEN: NO_OUTSTANDING,
  BRAND_EARNINGS_PENDING: NO_OUTSTANDING,
  BRAND_BALANCE_TO_WITHDRAW: NO_OUTSTANDING,
  BRAND_WITHDRAWAL_IN_PROGRESS: NO_OUTSTANDING,
};

const countOpenBrandOrders = async (brandId: string, client: DbClient): Promise<number> => {
  const returnWindowStart = new Date(Date.now() - RETURN_WINDOW_MS);
  const brandFulfilmentGroups = { some: { brandId } };
  const [
    undeliveredOrRecentlyDeliveredGroups,
    unsettledRefunds,
    ordersOwedARefund,
    openDeliveryDisputes,
  ] = await Promise.all([
    client.orderFulfilmentGroup.count({
      where: {
        brandId,
        OR: [{ status: { in: OPEN_ORDER_STATUSES } }, { deliveredAt: { gt: returnWindowStart } }],
      },
    }),
    client.orderRefund.count({
      where: {
        status: { not: OrderRefundStatus.SUCCEEDED },
        order: { fulfilmentGroups: brandFulfilmentGroups },
      },
    }),
    client.order.count({
      where: {
        needsManualRefund: true,
        refunds: { none: {} },
        fulfilmentGroups: brandFulfilmentGroups,
      },
    }),
    client.logisticsAlert.count({
      where: {
        alertType: LogisticsAlertType.DELIVERY_DISPUTED,
        resolvedAt: null,
        OR: [
          { brandId },
          { fulfilmentGroup: { brandId } },
          { order: { fulfilmentGroups: brandFulfilmentGroups } },
        ],
      },
    }),
  ]);
  return (
    undeliveredOrRecentlyDeliveredGroups +
    unsettledRefunds +
    ordersOwedARefund +
    openDeliveryDisputes
  );
};

export const findBrandClosureOutstanding = async (
  userId: string,
  client: DbClient,
): Promise<BrandClosureOutstanding> => {
  const membership = await client.brandMembership.findFirst({
    where: { userId, role: BrandRole.OWNER },
    select: { brandId: true },
  });
  if (!membership) return NO_BRAND_CLOSURE_OUTSTANDING;

  const { brandId } = membership;
  const [openOrders, pendingPayouts, unavailableCommissions, payableBalance, openWithdrawals] =
    await Promise.all([
      countOpenBrandOrders(brandId, client),
      brandPayoutRepository.countPendingForBrand(brandId, client),
      commissionRepository.countUnavailableForBrand(brandId, client),
      getPayableBalance({ ownerType: WithdrawOwnerType.BUSINESS, brandId }, client),
      withdrawRepository.countOpenForBrand(brandId, client),
    ]);
  return {
    BRAND_ORDERS_OPEN: openOrders,
    BRAND_EARNINGS_PENDING: pendingPayouts + unavailableCommissions,
    BRAND_BALANCE_TO_WITHDRAW: payableBalance,
    BRAND_WITHDRAWAL_IN_PROGRESS: openWithdrawals,
  };
};

type OwnedBrandStatusRow = { account_status: AccountStatus };

export const lockOwnedBrandsAndAssertSuspended = async (
  userId: string,
  client: DbClient,
): Promise<void> => {
  const ownedBrands = await client.$queryRaw<OwnedBrandStatusRow[]>(Prisma.sql`
    SELECT brand.account_status
    FROM brands brand
    JOIN brand_memberships membership ON membership.brand_id = brand.id
    WHERE membership.user_id = ${userId}::uuid
      AND membership.role = ${BrandRole.OWNER}::"BrandRole"
    FOR UPDATE OF brand
  `);
  if (ownedBrands.some(({ account_status }) => account_status === AccountStatus.ACTIVE)) {
    throw accountPrivacyErrors.shopStillOpen();
  }
};

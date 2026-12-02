import { BASIS_POINTS_PER_WHOLE } from "#constants/money.constants.js";
import { prisma } from "#db/prisma.js";
import { Prisma } from "#generated/prisma/client.js";
import {
  BrandPayoutStatus,
  CommissionStatus,
  CouponRedemptionStatus,
  PartnerBookingStatus,
  PaymentMethod,
  PaymentTransactionStatus,
  PaymentTransactionType,
} from "#generated/prisma/enums.js";

import {
  OUTSTANDING_BRAND_PAYOUT_STATUSES,
  OUTSTANDING_COMMISSION_STATUSES,
} from "./financial-rollup.constants.js";
import type {
  AttributionCounts,
  PaidOrderMoneyTotals,
  PaymentMethodOrderTotals,
  PaymentMethodPayoutFees,
} from "./financial-rollup.types.js";
import { financialRollupLedgerRepository } from "./ledger/ledger.repository.js";

const EMPTY_PAID_ORDER_MONEY: PaidOrderMoneyTotals = {
  collected: 0,
  refunded: 0,
  orderFees: 0,
  couponSpend: 0,
  brandsOwed: 0,
  brandsPaid: 0,
  platformFees: 0,
  gatewayFees: 0,
  cancelledItems: 0,
  musesOwed: 0,
  musesPaid: 0,
  deliveryIncome: 0,
  codHandlingIncome: 0,
  refundedOrderFees: 0,
  gatewayCosts: 0,
  courierActualCosts: 0,
  courierQuotedCosts: 0,
  courierStandardCosts: 0,
  parcelsWithUnknownCourierCost: 0,
  bookedParcels: 0,
  museCommissions: 0,
  buildCommissionsToBrands: 0,
  platformCouponCosts: 0,
  outfiqeCoveredRefunds: 0,
};

export const financialRollupRepository = {
  ...financialRollupLedgerRepository,

  async sumOrderTotalsForTransactionType(
    type: PaymentTransactionType,
    since: Date | null,
  ): Promise<number> {
    const rows = await prisma.$queryRaw<{ total: number }[]>(Prisma.sql`
      SELECT COALESCE(SUM(o.total), 0)::int AS total
      FROM payment_transactions pt
      JOIN orders o ON o.id = pt.order_id
      WHERE pt.type = ${type}
        AND pt.status = ${PaymentTransactionStatus.SUCCEEDED}
        ${since ? Prisma.sql`AND pt.created_at >= ${since}` : Prisma.empty}
    `);
    return rows[0]?.total ?? 0;
  },

  async sumOrderTotalsByPaymentMethod(
    type: PaymentTransactionType,
    since: Date | null,
  ): Promise<PaymentMethodOrderTotals[]> {
    return prisma.$queryRaw<PaymentMethodOrderTotals[]>(Prisma.sql`
      SELECT
        o.payment_method AS "paymentMethod",
        COALESCE(SUM(o.total), 0)::int AS total,
        COUNT(*)::int AS "orderCount"
      FROM payment_transactions pt
      JOIN orders o ON o.id = pt.order_id
      WHERE pt.type = ${type}
        AND pt.status = ${PaymentTransactionStatus.SUCCEEDED}
        ${since ? Prisma.sql`AND pt.created_at >= ${since}` : Prisma.empty}
      GROUP BY o.payment_method
    `);
  },

  async sumRealizedBrandPayoutFeesByPaymentMethod(
    since: Date | null,
  ): Promise<PaymentMethodPayoutFees[]> {
    return prisma.$queryRaw<PaymentMethodPayoutFees[]>(Prisma.sql`
      SELECT
        o.payment_method AS "paymentMethod",
        COALESCE(SUM(bp.platform_fee), 0)::int AS "platformFee",
        COALESCE(SUM(bp.gateway_fee), 0)::int AS "gatewayFee"
      FROM brand_payouts bp
      JOIN order_items oi ON oi.id = bp.order_item_id
      JOIN orders o ON o.id = oi.order_id
      WHERE bp.status = ${BrandPayoutStatus.WITHDRAWN}
        ${since ? Prisma.sql`AND bp.created_at >= ${since}` : Prisma.empty}
      GROUP BY o.payment_method
    `);
  },

  async sumCreatorCommissionsByStatus(
    since: Date | null,
  ): Promise<Partial<Record<CommissionStatus, number>>> {
    const grouped = await prisma.creatorCommission.groupBy({
      by: ["status"],
      where: since ? { createdAt: { gte: since } } : undefined,
      _sum: { amount: true },
    });

    const sums: Partial<Record<CommissionStatus, number>> = {};
    for (const { status, _sum } of grouped) {
      sums[status] = _sum.amount ?? 0;
    }
    return sums;
  },

  async sumBrandPayoutsByStatus(
    since: Date | null,
  ): Promise<Partial<Record<BrandPayoutStatus, number>>> {
    const grouped = await prisma.brandPayout.groupBy({
      by: ["status"],
      where: since ? { createdAt: { gte: since } } : undefined,
      _sum: { netAmount: true },
    });

    const sums: Partial<Record<BrandPayoutStatus, number>> = {};
    for (const { status, _sum } of grouped) {
      sums[status] = _sum.netAmount ?? 0;
    }
    return sums;
  },

  async sumRealizedPlatformFee(since: Date | null): Promise<number> {
    const result = await prisma.brandPayout.aggregate({
      where: {
        status: BrandPayoutStatus.WITHDRAWN,
        ...(since ? { createdAt: { gte: since } } : {}),
      },
      _sum: { platformFee: true },
    });
    return result._sum.platformFee ?? 0;
  },

  async sumPaidOrderMoney(since: Date | null): Promise<PaidOrderMoneyTotals> {
    const [paidOrderMoney] = await prisma.$queryRaw<PaidOrderMoneyTotals[]>(Prisma.sql`
      WITH paid_orders AS (
        SELECT DISTINCT
          o.id, o.total, o.delivery_fee, o.cod_fee, o.platform_discount_total,
          o.payment_method, o.gateway_fee_rate_basis_points
        FROM payment_transactions pt
        JOIN orders o ON o.id = pt.order_id
        WHERE pt.type = ${PaymentTransactionType.PAYMENT}
          AND pt.status = ${PaymentTransactionStatus.SUCCEEDED}
          ${since ? Prisma.sql`AND pt.created_at >= ${since}` : Prisma.empty}
      ),
      order_money AS (
        SELECT
          COALESCE(SUM(total), 0)::int AS collected,
          COALESCE(SUM(delivery_fee + cod_fee), 0)::int AS "orderFees",
          COALESCE(SUM(platform_discount_total), 0)::int AS "couponSpend",
          COALESCE(SUM(delivery_fee), 0)::int AS "deliveryIncome",
          COALESCE(SUM(cod_fee), 0)::int AS "codHandlingIncome",
          COALESCE(SUM(
            ROUND(total::numeric * COALESCE(gateway_fee_rate_basis_points, 0)
              / ${BASIS_POINTS_PER_WHOLE}::numeric)
          ) FILTER (WHERE payment_method <> ${PaymentMethod.COD}), 0)::int
            AS "gatewayCosts"
        FROM paid_orders
      ),
      order_refund_money AS (
        SELECT
          COALESCE(SUM(r.fee_amount), 0)::int AS "refundedOrderFees",
          COALESCE(SUM(l.covered_amount), 0)::int AS "outfiqeCoveredRefunds"
        FROM order_refunds r
        JOIN paid_orders po ON po.id = r.order_id
        LEFT JOIN LATERAL (
          SELECT SUM(rl.amount) AS covered_amount
          FROM order_refund_lines rl
          WHERE rl.refund_id = r.id AND rl.covered_by_outfiqe
        ) l ON TRUE
      ),
      coupon_cost_money AS (
        SELECT COALESCE(SUM(GREATEST(cr.platform_funded_amount - cr.released_amount, 0)), 0)::int
          AS "platformCouponCosts"
        FROM coupon_redemptions cr
        JOIN paid_orders po ON po.id = cr.order_id
        WHERE cr.status <> ${CouponRedemptionStatus.RELEASED}
      ),
      courier_parcels AS (
        SELECT
          remittance_line.partner_fee_amount AS actual_fee,
          live_booking.partner_fee AS quoted_fee,
          live_booking.standard_parcel_fee AS standard_fee
        FROM shipments s
        JOIN paid_orders po ON po.id = s.order_id
        LEFT JOIN cod_remittance_lines remittance_line ON remittance_line.shipment_id = s.id
        LEFT JOIN LATERAL (
          SELECT b.id, b.partner_fee, b.standard_parcel_fee
          FROM shipment_partner_bookings b
          WHERE b.shipment_id = s.id AND b.status = ${PartnerBookingStatus.BOOKED}
          ORDER BY b.requested_at DESC
          LIMIT 1
        ) live_booking ON TRUE
        WHERE remittance_line.id IS NOT NULL OR live_booking.id IS NOT NULL
      ),
      courier_money AS (
        SELECT
          COALESCE(SUM(actual_fee), 0)::int AS "courierActualCosts",
          COALESCE(SUM(quoted_fee) FILTER (WHERE actual_fee IS NULL), 0)::int
            AS "courierQuotedCosts",
          COALESCE(SUM(standard_fee) FILTER (
            WHERE actual_fee IS NULL AND quoted_fee IS NULL
          ), 0)::int AS "courierStandardCosts",
          COUNT(*) FILTER (
            WHERE actual_fee IS NULL AND quoted_fee IS NULL AND standard_fee IS NULL
          )::int AS "parcelsWithUnknownCourierCost",
          COUNT(*)::int AS "bookedParcels"
        FROM courier_parcels
      ),
      refund_money AS (
        SELECT COALESCE(SUM(COALESCE(pt.amount, po.total)), 0)::int AS refunded
        FROM payment_transactions pt
        JOIN paid_orders po ON po.id = pt.order_id
        WHERE pt.type = ${PaymentTransactionType.REFUND}
          AND pt.status = ${PaymentTransactionStatus.SUCCEEDED}
      ),
      payout_money AS (
        SELECT
          COALESCE(SUM(bp.net_amount) FILTER (
            WHERE bp.status::text IN (${Prisma.join([...OUTSTANDING_BRAND_PAYOUT_STATUSES])})
          ), 0)::int AS "brandsOwed",
          COALESCE(SUM(bp.net_amount) FILTER (
            WHERE bp.status = ${BrandPayoutStatus.WITHDRAWN}
          ), 0)::int AS "brandsPaid",
          COALESCE(SUM(bp.platform_fee) FILTER (
            WHERE bp.status <> ${BrandPayoutStatus.VOIDED}
          ), 0)::int AS "platformFees",
          COALESCE(SUM(bp.gateway_fee) FILTER (
            WHERE bp.status <> ${BrandPayoutStatus.VOIDED}
          ), 0)::int AS "gatewayFees",
          COALESCE(SUM(bp.gross_amount) FILTER (
            WHERE bp.status = ${BrandPayoutStatus.VOIDED}
          ), 0)::int AS "cancelledItems"
        FROM brand_payouts bp
        JOIN order_items oi ON oi.id = bp.order_item_id
        JOIN paid_orders po ON po.id = oi.order_id
      ),
      commission_money AS (
        SELECT
          COALESCE(SUM(cc.amount) FILTER (
            WHERE cc.status::text IN (${Prisma.join([...OUTSTANDING_COMMISSION_STATUSES])})
          ), 0)::int AS "musesOwed",
          COALESCE(SUM(cc.amount) FILTER (
            WHERE cc.status = ${CommissionStatus.PAID}
          ), 0)::int AS "musesPaid",
          COALESCE(SUM(cc.amount) FILTER (
            WHERE cc.recipient_brand_id IS NULL AND cc.status <> ${CommissionStatus.VOIDED}
          ), 0)::int AS "museCommissions",
          COALESCE(SUM(cc.amount) FILTER (
            WHERE cc.recipient_brand_id IS NOT NULL AND cc.status <> ${CommissionStatus.VOIDED}
          ), 0)::int AS "buildCommissionsToBrands"
        FROM creator_commissions cc
        JOIN order_items oi ON oi.id = cc.order_item_id
        JOIN paid_orders po ON po.id = oi.order_id
      )
      SELECT *
      FROM order_money, refund_money, payout_money, commission_money,
        order_refund_money, coupon_cost_money, courier_money
    `);
    return paidOrderMoney ?? EMPTY_PAID_ORDER_MONEY;
  },

  async sumAttributionCounts(since: Date | null): Promise<AttributionCounts> {
    const rows = await prisma.$queryRaw<AttributionCounts[]>(Prisma.sql`
      SELECT
        COUNT(*)::int AS "totalItems",
        COUNT(oi.attributed_creator_id)::int AS "attributedItems"
      FROM order_items oi
      JOIN orders o ON o.id = oi.order_id
      WHERE EXISTS (
        SELECT 1 FROM payment_transactions pt
        WHERE pt.order_id = o.id
          AND pt.type = ${PaymentTransactionType.PAYMENT}
          AND pt.status = ${PaymentTransactionStatus.SUCCEEDED}
      )
      ${since ? Prisma.sql`AND oi.created_at >= ${since}` : Prisma.empty}
    `);
    return rows[0] ?? { totalItems: 0, attributedItems: 0 };
  },

  async sumCouponSpend(since: Date | null): Promise<number> {
    const result = await prisma.couponRedemption.aggregate({
      where: {
        status: { not: CouponRedemptionStatus.RELEASED },
        ...(since ? { createdAt: { gte: since } } : {}),
      },
      _sum: { platformFundedAmount: true },
    });
    return result._sum.platformFundedAmount ?? 0;
  },
};

import { prisma } from "#db/prisma.js";
import type { Prisma } from "#generated/prisma/client.js";
import { SELLER_VERIFICATION_SELECT } from "#lib/seller-disclosure.utils.js";

const receiptSelect = {
  id: true,
  createdAt: true,
  deliveredAt: true,
  fulfilmentStatus: true,
  currency: true,
  fullName: true,
  phone: true,
  address: true,
  city: true,
  landmark: true,
  paymentMethod: true,
  paymentStatus: true,
  subtotal: true,
  brandDiscountTotal: true,
  platformDiscountTotal: true,
  deliveryFee: true,
  codFee: true,
  total: true,
  refundedAmount: true,
  items: {
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    select: {
      qty: true,
      refundedQty: true,
      listUnitPrice: true,
      unitPrice: true,
      brandDiscountAmount: true,
      platformDiscountAmount: true,
      size: { select: { label: true } },
      product: {
        select: {
          name: true,
          brandId: true,
          brand: {
            select: { name: true, verification: { select: SELLER_VERIFICATION_SELECT } },
          },
        },
      },
    },
  },
} satisfies Prisma.OrderSelect;

export type ReceiptOrderRow = Prisma.OrderGetPayload<{ select: typeof receiptSelect }>;

export const receiptRepository = {
  findForBuyer(userId: string, orderId: string): Promise<ReceiptOrderRow | null> {
    return prisma.order.findFirst({ where: { id: orderId, userId }, select: receiptSelect });
  },

  findForPlatform(orderId: string): Promise<ReceiptOrderRow | null> {
    return prisma.order.findUnique({ where: { id: orderId }, select: receiptSelect });
  },
};

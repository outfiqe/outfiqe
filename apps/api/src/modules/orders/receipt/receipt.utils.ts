import type {
  OrderReceipt,
  OrderReceiptLine,
  OrderReceiptSeller,
  PlatformBusinessDetails,
} from "@outfiqe/types";
import { formatOrderReference } from "@outfiqe/utils";

import { toSellerDisclosure } from "#lib/seller-disclosure.utils.js";

import type { ReceiptOrderRow } from "./receipt.repository.js";

type ReceiptItemRow = ReceiptOrderRow["items"][number];

const toReceiptLine = ({
  qty,
  refundedQty,
  listUnitPrice,
  unitPrice,
  brandDiscountAmount,
  platformDiscountAmount,
  size,
  product,
}: ReceiptItemRow): OrderReceiptLine => ({
  productName: product.name,
  brandName: product.brand.name,
  sizeLabel: size.label,
  quantity: qty,
  cancelledQuantity: refundedQty,
  listUnitPrice,
  unitPrice,
  brandDiscount: brandDiscountAmount * qty,
  platformDiscount: platformDiscountAmount,
  lineTotal: unitPrice * qty - platformDiscountAmount,
});

const listSellers = (items: ReceiptItemRow[]): OrderReceiptSeller[] => {
  const brandById = new Map(items.map(({ product }) => [product.brandId, product.brand]));
  return [...brandById.values()].map(({ name, verification }) => ({
    brandName: name,
    details: toSellerDisclosure(verification),
  }));
};

export const toOrderReceipt = (
  order: ReceiptOrderRow,
  platform: PlatformBusinessDetails,
): OrderReceipt => {
  const {
    id,
    createdAt,
    deliveredAt,
    fulfilmentStatus,
    currency,
    fullName,
    phone,
    address,
    city,
    landmark,
    paymentMethod,
    paymentStatus,
    subtotal,
    brandDiscountTotal,
    platformDiscountTotal,
    deliveryFee,
    codFee,
    total,
    refundedAmount,
    items,
  } = order;

  return {
    orderId: id,
    orderNumber: formatOrderReference(id),
    placedAt: createdAt.toISOString(),
    deliveredAt: deliveredAt?.toISOString() ?? null,
    fulfilmentStatus,
    currency,
    buyer: { fullName, phone, address, city, landmark },
    lines: items.map(toReceiptLine),
    amounts: {
      subtotal,
      brandDiscountTotal,
      platformDiscountTotal,
      deliveryFee,
      codFee,
      total,
      refundedAmount,
    },
    payment: { method: paymentMethod, status: paymentStatus },
    sellers: listSellers(items),
    platform,
  };
};

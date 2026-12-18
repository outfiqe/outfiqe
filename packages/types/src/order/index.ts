import type { PlatformBusinessDetails, SellerDisclosure } from "../compliance";

export type PaymentMethod = "COD" | "ESEWA" | "KHALTI";
export type PaymentStatus =
  "INITIATED" | "PAID" | "DUE" | "FAILED" | "REFUNDED" | "PARTIALLY_REFUNDED";
export type FulfilmentStatus =
  "PLACED" | "PACKED" | "SHIPPED" | "DELIVERED" | "CANCELLED" | "RETURNED";
export type PaymentTransactionType = "PAYMENT" | "REFUND";
export type PaymentTransactionStatus = "INITIATED" | "SUCCEEDED" | "FAILED" | "CANCELLED";

export const OrderRefundMethod = {
  GATEWAY: "GATEWAY",
  CASH_NOT_COLLECTED: "CASH_NOT_COLLECTED",
  MANUAL_TRANSFER: "MANUAL_TRANSFER",
} as const;
export type OrderRefundMethod = (typeof OrderRefundMethod)[keyof typeof OrderRefundMethod];

export const OrderRefundStatus = {
  PENDING: "PENDING",
  SUCCEEDED: "SUCCEEDED",
  NEEDS_MANUAL: "NEEDS_MANUAL",
} as const;
export type OrderRefundStatus = (typeof OrderRefundStatus)[keyof typeof OrderRefundStatus];

export const OrderRefundCause = {
  CUSTOMER_CANCELLED: "CUSTOMER_CANCELLED",
  BRAND_UNAVAILABLE: "BRAND_UNAVAILABLE",
  HUB_INSPECTION_FAILED: "HUB_INSPECTION_FAILED",
  RETURNED: "RETURNED",
  CUSTOMER_REFUSED: "CUSTOMER_REFUSED",
  STAFF_ADJUSTMENT: "STAFF_ADJUSTMENT",
  PARTNER_FAILED: "PARTNER_FAILED",
  SOLD_OUT_AT_PAYMENT: "SOLD_OUT_AT_PAYMENT",
} as const;
export type OrderRefundCause = (typeof OrderRefundCause)[keyof typeof OrderRefundCause];

export const RefundDestinationKind = {
  KHALTI: "KHALTI",
  ESEWA: "ESEWA",
  BANK: "BANK",
} as const;
export type RefundDestinationKind =
  (typeof RefundDestinationKind)[keyof typeof RefundDestinationKind];

export type OrderReceiptLine = {
  productName: string;
  brandName: string;
  sizeLabel: string;
  quantity: number;
  cancelledQuantity: number;
  listUnitPrice: number;
  unitPrice: number;
  brandDiscount: number;
  platformDiscount: number;
  lineTotal: number;
};

export type OrderReceiptSeller = {
  brandName: string;
  details: SellerDisclosure | null;
};

export type OrderReceipt = {
  orderId: string;
  orderNumber: string;
  placedAt: string;
  deliveredAt: string | null;
  fulfilmentStatus: FulfilmentStatus;
  currency: string;
  buyer: {
    fullName: string;
    phone: string;
    address: string;
    city: string;
    landmark: string | null;
  };
  lines: OrderReceiptLine[];
  amounts: {
    subtotal: number;
    brandDiscountTotal: number;
    platformDiscountTotal: number;
    deliveryFee: number;
    codFee: number;
    total: number;
    refundedAmount: number;
  };
  payment: { method: PaymentMethod; status: PaymentStatus };
  sellers: OrderReceiptSeller[];
  platform: PlatformBusinessDetails;
};

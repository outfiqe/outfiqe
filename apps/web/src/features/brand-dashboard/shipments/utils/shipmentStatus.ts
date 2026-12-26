import type { FulfilmentStatusValue, PaymentStatusValue } from "@/features/orders";

import type { FulfilmentModeValue } from "../../pickups/api/brandPickupSchemas";
import type { OrderFulfilmentSummary } from "../api/brandFulfilmentSchemas";

export const ORDER_SUMMARY_LABEL: Record<OrderFulfilmentSummary, string> = {
  UNFULFILLED: "No parcels shipped",
  PARTIALLY_SHIPPED: "Some parcels shipped",
  SHIPPED: "All parcels shipped",
  FULFILLED: "All parcels delivered",
  CANCELLED: "Order cancelled",
  RETURNED: "Order returned",
};

export const PAYMENT_STATUS_LABEL: Record<PaymentStatusValue, string> = {
  INITIATED: "Payment pending",
  PAID: "Paid",
  DUE: "Cash on delivery",
  FAILED: "Payment failed",
  REFUNDED: "Refunded",
  PARTIALLY_REFUNDED: "Partly refunded",
};

const NEXT_STATUS: Partial<Record<FulfilmentStatusValue, FulfilmentStatusValue>> = {
  PLACED: "PACKED",
  PACKED: "SHIPPED",
  SHIPPED: "DELIVERED",
};

export const nextShipmentStatus = (
  status: FulfilmentStatusValue,
): "PACKED" | "SHIPPED" | "DELIVERED" | null => {
  const next = NEXT_STATUS[status];
  return next === "PACKED" || next === "SHIPPED" || next === "DELIVERED" ? next : null;
};

export const canRequestCancellation = (status: FulfilmentStatusValue): boolean =>
  status === "PLACED" || status === "PACKED" || status === "SHIPPED";

export const isDeliveredByOutfiqe = ({ fulfilmentMode }: { fulfilmentMode: FulfilmentModeValue }) =>
  fulfilmentMode === "OUTFIQE_LOGISTICS";

export const unitsStillToSend = ({ qty, refundedQty }: { qty: number; refundedQty: number }) =>
  qty - refundedQty;

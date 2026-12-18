import type {
  FulfilmentStatusValue,
  PaymentStatusValue,
} from "@/features/orders/api/ordersSchemas";

import {
  FULFILMENT_MODE,
  type FulfilmentMode,
  type OrderFulfilmentSummary,
  PICKUP_STATUS,
  type PickupStatus,
} from "../api/brandOrdersSchemas";

type BadgeTone = "neutral" | "positive" | "negative";

type StatusDescription = { label: string; tone: BadgeTone };

const SHORT_ORDER_ID_LENGTH = 8;

export const SHIPMENT_STATUS_LABEL: Record<FulfilmentStatusValue, string> = {
  PLACED: "To pack",
  PACKED: "Packed",
  SHIPPED: "Shipped",
  DELIVERED: "Delivered",
  CANCELLED: "Cancelled",
  RETURNED: "Returned",
};

const SHIPMENT_STATUS_TONE: Record<FulfilmentStatusValue, BadgeTone> = {
  PLACED: "neutral",
  PACKED: "neutral",
  SHIPPED: "neutral",
  DELIVERED: "positive",
  CANCELLED: "negative",
  RETURNED: "negative",
};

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

const PICKUP_STATUS_DESCRIPTION: Partial<Record<PickupStatus, StatusDescription>> = {
  [PICKUP_STATUS.AWAITING_BRAND]: { label: "To pack", tone: "neutral" },
  [PICKUP_STATUS.READY_FOR_PICKUP]: { label: "Ready for pickup", tone: "positive" },
  [PICKUP_STATUS.PICKED_UP]: { label: "Picked up", tone: "positive" },
  [PICKUP_STATUS.AT_HUB]: { label: "At Outfiqe hub", tone: "positive" },
  [PICKUP_STATUS.RETURN_AT_HUB]: { label: "Coming back", tone: "negative" },
  [PICKUP_STATUS.RETURNING_TO_BRAND]: { label: "On its way back", tone: "negative" },
  [PICKUP_STATUS.RETURNED_TO_BRAND]: { label: "Returned to you", tone: "negative" },
  [PICKUP_STATUS.CANCELLED]: { label: "Cancelled", tone: "negative" },
};

type ShipmentStatusSource = {
  status: FulfilmentStatusValue;
  fulfilmentMode: FulfilmentMode;
  pickupStatus: PickupStatus | null;
};

export const describeShipmentStatus = ({
  status,
  fulfilmentMode,
  pickupStatus,
}: ShipmentStatusSource): StatusDescription => {
  const pickupDescription = pickupStatus ? PICKUP_STATUS_DESCRIPTION[pickupStatus] : undefined;
  if (fulfilmentMode === FULFILMENT_MODE.OUTFIQE_LOGISTICS && pickupDescription) {
    return pickupDescription;
  }
  return { label: SHIPMENT_STATUS_LABEL[status], tone: SHIPMENT_STATUS_TONE[status] };
};

type AdvanceableStatus = "PACKED" | "SHIPPED" | "DELIVERED";

const NEXT_STATUS: Partial<Record<FulfilmentStatusValue, AdvanceableStatus>> = {
  PLACED: "PACKED",
  PACKED: "SHIPPED",
  SHIPPED: "DELIVERED",
};

export const nextShipmentStatus = (status: FulfilmentStatusValue): AdvanceableStatus | null =>
  NEXT_STATUS[status] ?? null;

const CANCELLABLE_STATUSES: readonly FulfilmentStatusValue[] = ["PLACED", "PACKED", "SHIPPED"];

export const canRequestCancellation = (status: FulfilmentStatusValue): boolean =>
  CANCELLABLE_STATUSES.includes(status);

export const formatShortOrderId = (orderId: string): string =>
  orderId.slice(0, SHORT_ORDER_ID_LENGTH).toUpperCase();

export const unitsStillToSend = ({ qty, refundedQty }: { qty: number; refundedQty: number }) =>
  qty - refundedQty;

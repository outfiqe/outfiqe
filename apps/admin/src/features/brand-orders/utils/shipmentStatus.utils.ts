import type { FulfilmentStatusValue } from "@/features/orders/api/ordersSchemas";

import type { OrderFulfilmentSummary } from "../api/brandOrdersSchemas";

export const ORDER_SUMMARY_LABEL: Record<OrderFulfilmentSummary, string> = {
  UNFULFILLED: "No parcels shipped",
  PARTIALLY_SHIPPED: "Some parcels shipped",
  SHIPPED: "All parcels shipped",
  FULFILLED: "All parcels delivered",
  CANCELLED: "Order cancelled",
  RETURNED: "Order returned",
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

export const unitsStillToSend = ({ qty, refundedQty }: { qty: number; refundedQty: number }) =>
  qty - refundedQty;

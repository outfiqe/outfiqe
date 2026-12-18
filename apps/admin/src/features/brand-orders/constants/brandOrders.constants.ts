import type { PickupStatus, UnavailableItemReport } from "../api/brandOrdersSchemas";

export const UNAVAILABLE_REASON_MIN_LENGTH = 3;
export const UNAVAILABLE_REASON_MAX_LENGTH = 500;
export const CANCELLATION_REASON_MIN_LENGTH = 5;
export const CANCELLATION_REASON_MAX_LENGTH = 500;

export const UNAVAILABLE_REPORT_STATUS_LABEL: Record<UnavailableItemReport["status"], string> = {
  PENDING: "Waiting for Outfiqe",
  APPROVED: "Approved, buyer refunded",
  REJECTED: "Not approved, please send it",
};

export const PICKUP_PROGRESS_MESSAGE: Partial<Record<PickupStatus, string>> = {
  PICKED_UP: "An Outfiqe rider has collected this order. Nothing more to do.",
  AT_HUB: "This order is at the Outfiqe hub. Nothing more to do.",
  IN_PARCEL: "Outfiqe has packed this order for delivery. Nothing more to do.",
  RETURN_AT_HUB: "This order is coming back. A rider will bring the items to you.",
  RETURNING_TO_BRAND: "A rider is bringing these items back to you.",
  RETURNED_TO_BRAND: "These items were returned to you.",
  CANCELLED: "This order was cancelled.",
};

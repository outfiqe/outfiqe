import type { BadgeProps } from "@outfiqe/design-system";

import { OFFER_REFUND_STATUS, type OfferStatus } from "../api/brandOutfitOffersSchemas";

export const OFFER_STATUS_LABEL: Record<OfferStatus, string> = {
  PAYMENT_PENDING: "Waiting for payment",
  PAYMENT_FAILED: "Payment failed",
  AWAITING_RESPONSE: "Waiting for answer",
  ACCEPTED: "Accepted",
  POSTED: "Dropped",
  RELEASED: "Paid out",
  DECLINED: "Declined",
  CANCELLED: "Cancelled",
  EXPIRED: "Expired",
  LOOK_REMOVED: "Look removed",
};

export const OFFER_STATUS_TONE: Record<OfferStatus, NonNullable<BadgeProps["tone"]>> = {
  PAYMENT_PENDING: "neutral",
  PAYMENT_FAILED: "negative",
  AWAITING_RESPONSE: "neutral",
  ACCEPTED: "positive",
  POSTED: "positive",
  RELEASED: "positive",
  DECLINED: "negative",
  CANCELLED: "negative",
  EXPIRED: "negative",
  LOOK_REMOVED: "negative",
};

export const OFFER_REFUND_LABEL = {
  [OFFER_REFUND_STATUS.NOT_NEEDED]: null,
  [OFFER_REFUND_STATUS.PENDING]: "Refund in progress.",
  [OFFER_REFUND_STATUS.REFUNDED]: "Refunded.",
  [OFFER_REFUND_STATUS.NEEDS_MANUAL_REFUND]:
    "Our team is refunding this by hand. It can take a few working days.",
} as const;

import type {
  CommissionStatus,
  OutfitOfferStatus,
  PaymentStatus,
  WithdrawRequestStatus,
} from "@outfiqe/types";

import type { StatusDescription } from "./recordList.types";

export const PAYMENT_STATUS_DESCRIPTION: Record<PaymentStatus, StatusDescription> = {
  INITIATED: { label: "Payment pending", tone: "neutral" },
  PAID: { label: "Paid", tone: "positive" },
  DUE: { label: "Cash on delivery", tone: "neutral" },
  FAILED: { label: "Payment failed", tone: "negative" },
  REFUNDED: { label: "Refunded", tone: "negative" },
  PARTIALLY_REFUNDED: { label: "Partly refunded", tone: "neutral" },
};

export const WITHDRAW_REQUEST_STATUS_DESCRIPTION: Record<WithdrawRequestStatus, StatusDescription> =
  {
    PENDING: { label: "Pending", tone: "neutral" },
    UNDER_REVIEW: { label: "Under review", tone: "neutral" },
    APPROVED: { label: "Approved", tone: "positive" },
    PAID: { label: "Paid", tone: "positive" },
    REJECTED: { label: "Rejected", tone: "negative" },
  };

export const COMMISSION_STATUS_DESCRIPTION: Record<CommissionStatus, StatusDescription> = {
  PENDING: { label: "Pending", tone: "neutral" },
  APPROVED: { label: "Approved", tone: "positive" },
  AVAILABLE: { label: "Available", tone: "positive" },
  PAID: { label: "Paid", tone: "positive" },
  VOIDED: { label: "Voided", tone: "negative" },
};

export const OUTFIT_OFFER_STATUS_DESCRIPTION: Record<OutfitOfferStatus, StatusDescription> = {
  PAYMENT_PENDING: { label: "Waiting for payment", tone: "neutral" },
  PAYMENT_FAILED: { label: "Payment failed", tone: "negative" },
  AWAITING_RESPONSE: { label: "Waiting for answer", tone: "neutral" },
  ACCEPTED: { label: "Accepted", tone: "positive" },
  POSTED: { label: "Dropped", tone: "positive" },
  RELEASED: { label: "Paid out", tone: "positive" },
  DECLINED: { label: "Declined", tone: "negative" },
  CANCELLED: { label: "Cancelled", tone: "negative" },
  EXPIRED: { label: "Expired", tone: "negative" },
  LOOK_REMOVED: { label: "Look removed", tone: "negative" },
};

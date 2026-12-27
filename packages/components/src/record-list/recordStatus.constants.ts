import type { PaymentStatus, WithdrawRequestStatus } from "@outfiqe/types";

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

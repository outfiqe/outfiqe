import { OFFER_REFUND_STATUS } from "../api/brandOutfitOffersSchemas";

export const OFFER_REFUND_LABEL = {
  [OFFER_REFUND_STATUS.NOT_NEEDED]: null,
  [OFFER_REFUND_STATUS.PENDING]: "Refund in progress.",
  [OFFER_REFUND_STATUS.REFUNDED]: "Refunded.",
  [OFFER_REFUND_STATUS.NEEDS_MANUAL_REFUND]:
    "Our team is refunding this by hand. It can take a few working days.",
} as const;

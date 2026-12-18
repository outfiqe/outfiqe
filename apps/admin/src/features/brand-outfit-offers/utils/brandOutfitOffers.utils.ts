import { formatDateTime } from "@outfiqe/utils";

import { type BrandOutfitOffer, OFFER_STATUS } from "../api/brandOutfitOffersSchemas";
import { OFFER_REFUND_LABEL } from "../constants/brandOutfitOffers.constants";

export const canCancelOffer = ({ status }: BrandOutfitOffer): boolean =>
  status === OFFER_STATUS.AWAITING_RESPONSE;

export const isAwaitingPayment = ({ status }: BrandOutfitOffer): boolean =>
  status === OFFER_STATUS.PAYMENT_PENDING;

export const describeOfferDeadline = ({
  status,
  acceptBy,
  postBy,
  releaseAt,
}: BrandOutfitOffer): string | null => {
  if (status === OFFER_STATUS.AWAITING_RESPONSE && acceptBy) {
    return `The muse answers by ${formatDateTime(acceptBy)}`;
  }
  if (status === OFFER_STATUS.ACCEPTED && postBy) {
    return `The muse drops the look by ${formatDateTime(postBy)}`;
  }
  if (status === OFFER_STATUS.POSTED && releaseAt) {
    return `Money is released on ${formatDateTime(releaseAt)} if the look stays up`;
  }
  return null;
};

export const describeOfferRefund = ({ refundStatus }: BrandOutfitOffer): string | null =>
  OFFER_REFUND_LABEL[refundStatus];

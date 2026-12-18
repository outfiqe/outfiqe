import { z } from "zod";

export const OFFER_STATUS = {
  PAYMENT_PENDING: "PAYMENT_PENDING",
  PAYMENT_FAILED: "PAYMENT_FAILED",
  AWAITING_RESPONSE: "AWAITING_RESPONSE",
  ACCEPTED: "ACCEPTED",
  POSTED: "POSTED",
  RELEASED: "RELEASED",
  DECLINED: "DECLINED",
  CANCELLED: "CANCELLED",
  EXPIRED: "EXPIRED",
  LOOK_REMOVED: "LOOK_REMOVED",
} as const;
export const offerStatusSchema = z.enum(OFFER_STATUS);
export type OfferStatus = z.infer<typeof offerStatusSchema>;

export const OFFER_REFUND_STATUS = {
  NOT_NEEDED: "NOT_NEEDED",
  PENDING: "PENDING",
  REFUNDED: "REFUNDED",
  NEEDS_MANUAL_REFUND: "NEEDS_MANUAL_REFUND",
} as const;
export const offerRefundStatusSchema = z.enum(OFFER_REFUND_STATUS);

export const brandOutfitOfferSchema = z.object({
  id: z.string(),
  outfitId: z.string(),
  outfitTitle: z.string().nullable(),
  creator: z.object({ id: z.string(), name: z.string(), handle: z.string() }),
  amount: z.number(),
  note: z.string().nullable(),
  status: offerStatusSchema,
  refundStatus: offerRefundStatusSchema,
  acceptBy: z.string().nullable(),
  postBy: z.string().nullable(),
  releaseAt: z.string().nullable(),
  createdAt: z.string(),
});
export type BrandOutfitOffer = z.infer<typeof brandOutfitOfferSchema>;

export const brandOutfitOffersPageSchema = z.object({
  items: z.array(brandOutfitOfferSchema),
  nextCursor: z.string().nullable(),
});
export type BrandOutfitOffersPage = z.infer<typeof brandOutfitOffersPageSchema>;

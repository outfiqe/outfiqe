import { z } from "zod";

export const BRAND_PAYOUT_STATUS = {
  PENDING: "PENDING",
  AVAILABLE: "AVAILABLE",
  WITHDRAWN: "WITHDRAWN",
  VOIDED: "VOIDED",
} as const;
export const brandPayoutStatusSchema = z.enum(BRAND_PAYOUT_STATUS);
export type BrandPayoutStatus = z.infer<typeof brandPayoutStatusSchema>;

export const brandEarningsSummarySchema = z.object({
  totalPayouts: z.number(),
  pending: z.number(),
  available: z.number(),
  withdrawn: z.number(),
  buildCommissionEarnings: z.number(),
});
export type BrandEarningsSummary = z.infer<typeof brandEarningsSummarySchema>;

export const brandPayoutSchema = z.object({
  id: z.string(),
  productName: z.string(),
  grossAmount: z.number(),
  platformFee: z.number(),
  netAmount: z.number(),
  status: brandPayoutStatusSchema,
  platformFundedDiscountApplied: z.boolean(),
  createdAt: z.string(),
});
export type BrandPayout = z.infer<typeof brandPayoutSchema>;

export const brandPayoutsPageSchema = z.object({
  items: z.array(brandPayoutSchema),
  nextCursor: z.string().nullable(),
});
export type BrandPayoutsPage = z.infer<typeof brandPayoutsPageSchema>;

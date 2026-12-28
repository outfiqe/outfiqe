import { z } from "zod";

import { brandPayoutStatusSchema } from "../../shipments/api/brandFulfilmentSchemas";

export const brandPayoutSummarySchema = z.object({
  totalPayouts: z.number(),
  pending: z.number(),
  available: z.number(),
  withdrawn: z.number(),
  buildCommissionEarnings: z.number().default(0),
});
export type BrandPayoutSummary = z.infer<typeof brandPayoutSummarySchema>;

export const brandSaleSchema = z.object({
  id: z.string(),
  productName: z.string(),
  imageUrl: z.string().nullable(),
  fulfilmentGroupId: z.string().nullable(),
  grossAmount: z.number(),
  platformFee: z.number(),
  netAmount: z.number(),
  status: brandPayoutStatusSchema,
  platformFundedDiscountApplied: z.boolean(),
  createdAt: z.string(),
});
export type BrandSale = z.infer<typeof brandSaleSchema>;

export const brandSalesPageSchema = z.object({
  items: z.array(brandSaleSchema),
  nextCursor: z.string().nullable(),
});
export type BrandSalesPage = z.infer<typeof brandSalesPageSchema>;

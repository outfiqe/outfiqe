import { z } from "zod";

export const BRAND_RETURN_STATUS = {
  AT_HUB: "AT_HUB",
  ON_ROUND: "ON_ROUND",
  DROPPED_OFF: "DROPPED_OFF",
  CONFIRMED: "CONFIRMED",
} as const;
export const brandReturnStatusSchema = z.enum(BRAND_RETURN_STATUS);

export const BRAND_RETURN_SOURCE = {
  PARCEL_RETURNED: "PARCEL_RETURNED",
  FAILED_INSPECTION: "FAILED_INSPECTION",
} as const;
export const brandReturnSourceSchema = z.enum(BRAND_RETURN_SOURCE);

const brandReturnLineSchema = z.object({
  productName: z.string(),
  imageUrl: z.string().nullable(),
  sizeLabel: z.string(),
  resellableQty: z.number(),
  damagedQty: z.number(),
});

export const brandReturnSchema = z.object({
  id: z.string(),
  orderId: z.string(),
  fulfilmentGroupId: z.string().nullable(),
  source: brandReturnSourceSchema,
  status: brandReturnStatusSchema,
  createdAt: z.string(),
  droppedOffAt: z.string().nullable(),
  confirmedAt: z.string().nullable(),
  isAutoConfirmed: z.boolean(),
  lines: z.array(brandReturnLineSchema),
});
export type BrandReturn = z.infer<typeof brandReturnSchema>;

export const brandReturnsPageSchema = z.object({
  items: z.array(brandReturnSchema),
  nextCursor: z.string().nullable(),
});
export type BrandReturnsPage = z.infer<typeof brandReturnsPageSchema>;

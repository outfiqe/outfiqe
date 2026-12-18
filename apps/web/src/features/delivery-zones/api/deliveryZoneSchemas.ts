import { z } from "zod";

export const deliveryZoneSchema = z.object({
  id: z.string(),
  name: z.string(),
  isDefault: z.boolean(),
  standardDeliveryFee: z.number(),
  freeDeliveryThreshold: z.number(),
  codHandlingFee: z.number(),
  updatedAt: z.string(),
});
export type DeliveryZone = z.infer<typeof deliveryZoneSchema>;

export const deliveryEstimateSchema = z.object({
  from: z.string(),
  by: z.string(),
});
export type DeliveryEstimate = z.infer<typeof deliveryEstimateSchema>;

export const deliveryQuoteSchema = z.object({
  zoneId: z.string(),
  zoneName: z.string(),
  deliveryFee: z.number(),
  codHandlingFee: z.number(),
  freeDeliveryThreshold: z.number(),
  estimatedDelivery: deliveryEstimateSchema.nullable(),
});
export type DeliveryQuote = z.infer<typeof deliveryQuoteSchema>;

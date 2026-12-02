import { z } from "zod";

import { locationLevelSchema } from "@/features/locations/api/locationsSchemas";

const deliveryZoneFeeValuesSchema = z.object({
  standardDeliveryFee: z.number(),
  freeDeliveryThreshold: z.number(),
  codHandlingFee: z.number(),
});

const deliveryZoneLocationSchema = z.object({
  id: z.string(),
  level: locationLevelSchema,
  label: z.string(),
});
export type DeliveryZoneLocation = z.infer<typeof deliveryZoneLocationSchema>;

export const deliveryZoneSchema = deliveryZoneFeeValuesSchema.extend({
  id: z.string(),
  name: z.string(),
  countryCode: z.string(),
  minDeliveryDays: z.number().nullable(),
  maxDeliveryDays: z.number().nullable(),
  isDefault: z.boolean(),
  cities: z.array(z.string()).default([]),
  locations: z.array(deliveryZoneLocationSchema).default([]),
  updatedAt: z.string(),
});
export type DeliveryZone = z.infer<typeof deliveryZoneSchema>;

const deliveryZoneSnapshotSchema = deliveryZoneFeeValuesSchema.extend({
  name: z.string(),
  isDefault: z.boolean(),
  cities: z.array(z.string()).default([]),
  locationIds: z.array(z.string()).default([]),
});

export const deliveryZoneHistoryEntrySchema = z.object({
  id: z.string(),
  zoneName: z.string(),
  changedByName: z.string(),
  oldValues: deliveryZoneSnapshotSchema,
  newValues: deliveryZoneSnapshotSchema,
  createdAt: z.string(),
});
export type DeliveryZoneHistoryEntry = z.infer<typeof deliveryZoneHistoryEntrySchema>;

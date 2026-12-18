import { z } from "zod";

export const locationLevelSchema = z.enum(["PROVINCE", "DISTRICT", "MUNICIPALITY", "AREA"]);
export const LocationLevel = locationLevelSchema.enum;
export type LocationLevelValue = z.infer<typeof locationLevelSchema>;

const locationPathEntrySchema = z.object({
  id: z.string(),
  level: locationLevelSchema,
  shortName: z.string(),
});

export const locationViewSchema = z.object({
  id: z.string(),
  level: locationLevelSchema,
  name: z.string(),
  shortName: z.string(),
  nameNe: z.string().nullable(),
  label: z.string(),
  path: z.array(locationPathEntrySchema),
});
export type LocationView = z.infer<typeof locationViewSchema>;

export const locationChildSchema = z.object({
  id: z.string(),
  level: locationLevelSchema,
  name: z.string(),
  shortName: z.string(),
  nameNe: z.string().nullable(),
  hasChildren: z.boolean(),
  isActive: z.boolean(),
  isDeliveryEnabled: z.boolean(),
  isDeliverable: z.boolean(),
});
export type LocationChild = z.infer<typeof locationChildSchema>;

export const locationChildrenResultSchema = z.object({ locations: z.array(locationChildSchema) });
export const locationSearchResultSchema = z.object({ locations: z.array(locationViewSchema) });

export const selectedLocationSchema = z.object({ id: z.string(), label: z.string() });
export type SelectedLocation = z.infer<typeof selectedLocationSchema>;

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
  isDeliverable: z.boolean(),
});
export type LocationChild = z.infer<typeof locationChildSchema>;

export const locationCitySchema = z.object({
  id: z.string(),
  name: z.string(),
  shortName: z.string(),
  label: z.string(),
  districtName: z.string().nullable(),
  isDeliverable: z.boolean(),
});
export type LocationCity = z.infer<typeof locationCitySchema>;

export const locationChildrenResultSchema = z.object({ locations: z.array(locationChildSchema) });
export const locationCitiesResultSchema = z.object({ cities: z.array(locationCitySchema) });

export const locationSelectionSchema = z.object({
  locationId: z.string().min(1),
  label: z.string(),
});
export type LocationSelection = z.infer<typeof locationSelectionSchema>;

export const buildRequiredLocationSchema = (requiredMessage: string) =>
  z.object({ locationId: z.string().min(1, requiredMessage), label: z.string() }, requiredMessage);

import { z } from "zod";

import { PLATFORM_DEFAULT_COUNTRY_CODE } from "#constants/country.constants.js";
import { countryCodeSchema } from "#lib/country.utils.js";

const SEARCH_MIN_QUERY_LENGTH = 2;
const SEARCH_MAX_QUERY_LENGTH = 100;
const SEARCH_DEFAULT_LIMIT = 10;
const SEARCH_MAX_LIMIT = 25;
const MIN_LIMIT = 1;
const AREA_NAME_MAX_LENGTH = 120;
const AREA_NAME_MIN_LENGTH = 1;

const areaNameSchema = z.string().trim().min(AREA_NAME_MIN_LENGTH).max(AREA_NAME_MAX_LENGTH);

export const searchLocationsQuerySchema = z.object({
  q: z.string().trim().min(SEARCH_MIN_QUERY_LENGTH).max(SEARCH_MAX_QUERY_LENGTH),
  limit: z.coerce.number().int().min(MIN_LIMIT).max(SEARCH_MAX_LIMIT).default(SEARCH_DEFAULT_LIMIT),
  countryCode: countryCodeSchema.default(PLATFORM_DEFAULT_COUNTRY_CODE),
});

export const searchManagedLocationsQuerySchema = searchLocationsQuerySchema.extend({
  provinceId: z.uuid().optional(),
});

export const listLocationsQuerySchema = z.object({
  parentId: z.uuid().optional(),
  countryCode: countryCodeSchema.default(PLATFORM_DEFAULT_COUNTRY_CODE),
});

export const listCitiesQuerySchema = z.object({
  provinceId: z.uuid(),
  countryCode: countryCodeSchema.default(PLATFORM_DEFAULT_COUNTRY_CODE),
});

export const locationIdParamSchema = z.object({ locationId: z.uuid() });

export const createAreaSchema = z.object({
  parentId: z.uuid(),
  name: areaNameSchema,
});

export const updateLocationSchema = z
  .object({
    name: areaNameSchema.optional(),
    isActive: z.boolean().optional(),
    isDeliveryEnabled: z.boolean().optional(),
  })
  .refine(
    ({ name, isActive, isDeliveryEnabled }) =>
      name !== undefined || isActive !== undefined || isDeliveryEnabled !== undefined,
    { message: "Provide a new name, an active state or a delivery state to change." },
  );

export type SearchLocationsQuery = z.infer<typeof searchLocationsQuerySchema>;
export type SearchManagedLocationsQuery = z.infer<typeof searchManagedLocationsQuerySchema>;
export type ListLocationsQuery = z.infer<typeof listLocationsQuerySchema>;
export type ListCitiesQuery = z.infer<typeof listCitiesQuerySchema>;
export type LocationIdParam = z.infer<typeof locationIdParamSchema>;
export type CreateAreaBody = z.infer<typeof createAreaSchema>;
export type UpdateLocationBody = z.infer<typeof updateLocationSchema>;

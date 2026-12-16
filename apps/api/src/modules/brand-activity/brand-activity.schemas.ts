import { z } from "zod";

import {
  BRAND_ACTIVITY_AREAS,
  type BrandActivityArea,
  DEFAULT_BRAND_ACTIVITY_PAGE_SIZE,
  MAX_BRAND_ACTIVITY_PAGE_SIZE,
} from "./brand-activity.constants.js";

const BRAND_ACTIVITY_AREA_NAMES = Object.keys(BRAND_ACTIVITY_AREAS) as [
  BrandActivityArea,
  ...BrandActivityArea[],
];

export const listBrandActivityQuerySchema = z
  .object({
    actorUserId: z.uuid().optional(),
    area: z.enum(BRAND_ACTIVITY_AREA_NAMES).optional(),
    from: z.coerce.date().optional(),
    to: z.coerce.date().optional(),
    cursor: z.uuid().optional(),
    limit: z.coerce
      .number()
      .int()
      .min(1)
      .max(MAX_BRAND_ACTIVITY_PAGE_SIZE)
      .optional()
      .default(DEFAULT_BRAND_ACTIVITY_PAGE_SIZE),
  })
  .refine(({ from, to }) => !from || !to || from <= to, {
    message: "The start date must be on or before the end date.",
  });

export type ListBrandActivityQuery = z.infer<typeof listBrandActivityQuerySchema>;

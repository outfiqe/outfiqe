import type { HeroSlideStatus, HeroTitleTone } from "@outfiqe/types";
import { z } from "zod";

import { productSummarySchema } from "@/lib/productSearchApi";

const statusValues = ["DRAFT", "PUBLISHED"] satisfies HeroSlideStatus[];
export const heroSlideStatusSchema = z.enum(statusValues);
export type HeroSlideStatusValue = z.infer<typeof heroSlideStatusSchema>;

const titleToneValues = ["LIGHT", "DARK_FIRST_LINE"] satisfies HeroTitleTone[];
export const heroTitleToneSchema = z.enum(titleToneValues);

export const heroSlideSchema = z.object({
  id: z.string(),
  tag: z.string(),
  title: z.string(),
  description: z.string(),
  imageUrl: z.string().nullable(),
  imageAssetId: z.string().nullable(),
  focusX: z.number(),
  focusY: z.number(),
  phoneImageUrl: z.string().nullable(),
  phoneImageAssetId: z.string().nullable(),
  titleTone: heroTitleToneSchema,
  isSponsored: z.boolean(),
  products: z.array(productSummarySchema),
  ctaLabel: z.string(),
  ctaHref: z.string(),
  status: heroSlideStatusSchema,
  sortOrder: z.number(),
});
export type HeroSlide = z.infer<typeof heroSlideSchema>;

import type { HeroTitleTone } from "@outfiqe/types";
import { HERO_FOCUS } from "@outfiqe/utils";
import { z } from "zod";

import { responsiveImageSchema } from "@/shared/lib/responsiveImage";

const titleToneValues = ["LIGHT", "DARK_FIRST_LINE"] satisfies HeroTitleTone[];

const heroProductSchema = z.object({
  id: z.string(),
  name: z.string(),
  imageUrl: z.string().nullable(),
  image: responsiveImageSchema.nullish(),
  price: z.number(),
  effectivePrice: z.number(),
  discountPercent: z.number().nullable(),
});
export type HeroProduct = z.infer<typeof heroProductSchema>;

export const publicHeroSlideSchema = z.object({
  id: z.string(),
  tag: z.string(),
  title: z.string(),
  description: z.string(),
  imageUrl: z.string().nullable(),
  image: responsiveImageSchema.nullish(),
  focusX: z.number().default(HERO_FOCUS.CENTER),
  focusY: z.number().default(HERO_FOCUS.CENTER),
  phoneImage: responsiveImageSchema.nullish(),
  titleTone: z.enum(titleToneValues).default("LIGHT"),
  isSponsored: z.boolean().default(false),
  products: z.array(heroProductSchema).default([]),
  ctaLabel: z.string(),
  ctaHref: z.string(),
});
export type PublicHeroSlide = z.infer<typeof publicHeroSlideSchema>;

export const heroSlideListSchema = z.array(publicHeroSlideSchema);

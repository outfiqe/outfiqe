import type { HeroTitleTone } from "@outfiqe/types";
import { HERO_FOCUS } from "@outfiqe/utils";
import { z } from "zod";

import { responsiveImageSchema } from "@/shared/lib/responsiveImage";

const titleToneValues = ["LIGHT", "DARK_FIRST_LINE"] satisfies HeroTitleTone[];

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
  ctaLabel: z.string(),
  ctaHref: z.string(),
});
export type PublicHeroSlide = z.infer<typeof publicHeroSlideSchema>;

export const heroSlideListSchema = z.array(publicHeroSlideSchema);

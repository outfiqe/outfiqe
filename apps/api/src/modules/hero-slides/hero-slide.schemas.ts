import type { HeroSlideStatus, HeroTitleTone } from "@outfiqe/types";
import { HERO_FOCUS, MAX_HERO_PRODUCTS } from "@outfiqe/utils";
import { z } from "zod";

const TAG_MAX = 60;
const TITLE_MAX = 120;
const DESCRIPTION_MAX = 280;
const CTA_LABEL_MAX = 40;

const statusValues = ["DRAFT", "PUBLISHED"] satisfies HeroSlideStatus[];
export const heroSlideStatusSchema = z.enum(statusValues);

const titleToneValues = ["LIGHT", "DARK_FIRST_LINE"] satisfies HeroTitleTone[];

const focusPercentSchema = z.number().int().min(HERO_FOCUS.MIN).max(HERO_FOCUS.MAX);

const heroProductIdsSchema = z
  .array(z.uuid())
  .max(MAX_HERO_PRODUCTS)
  .refine((productIds) => new Set(productIds).size === productIds.length, {
    message: "Choose each product only once.",
  });

export const createHeroSlideSchema = z.object({
  tag: z.string().trim().min(1).max(TAG_MAX),
  title: z.string().trim().min(1).max(TITLE_MAX),
  description: z.string().trim().min(1).max(DESCRIPTION_MAX),
  imageUrl: z.url().optional(),
  imageAssetId: z.uuid().nullable().optional(),
  focusX: focusPercentSchema.optional(),
  focusY: focusPercentSchema.optional(),
  phoneImageUrl: z.url().nullable().optional(),
  phoneImageAssetId: z.uuid().nullable().optional(),
  titleTone: z.enum(titleToneValues).optional(),
  isSponsored: z.boolean().optional(),
  productIds: heroProductIdsSchema.optional(),
  ctaLabel: z.string().trim().min(1).max(CTA_LABEL_MAX),
  ctaHref: z.string().trim().min(1),
  status: heroSlideStatusSchema.optional(),
  sortOrder: z.number().int().optional(),
});

export const updateHeroSlideSchema = createHeroSlideSchema.partial();

export const heroSlideIdParamSchema = z.object({ id: z.uuid() });

export type CreateHeroSlideBody = z.infer<typeof createHeroSlideSchema>;
export type UpdateHeroSlideBody = z.infer<typeof updateHeroSlideSchema>;
export type HeroSlideIdParam = z.infer<typeof heroSlideIdParamSchema>;

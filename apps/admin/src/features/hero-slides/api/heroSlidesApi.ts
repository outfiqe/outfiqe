import type { HeroTitleTone } from "@outfiqe/types";
import { z } from "zod";

import { apiClient } from "@/lib/apiClient";

import { type HeroSlide, heroSlideSchema, type HeroSlideStatusValue } from "./heroSlidesSchemas";

const listSchema = z.array(heroSlideSchema);

export type SaveHeroSlideInput = {
  tag: string;
  title: string;
  description: string;
  ctaLabel: string;
  ctaHref: string;
  imageUrl?: string;
  imageAssetId?: string;
  focusX: number;
  focusY: number;
  phoneImageUrl: string | null;
  phoneImageAssetId: string | null;
  titleTone: HeroTitleTone;
  isSponsored: boolean;
  productIds: string[];
};

export const heroSlidesApi = {
  async list(): Promise<HeroSlide[]> {
    const res = await apiClient.get<HeroSlide[]>("/hero-slides/admin");
    return listSchema.parse(res.data);
  },

  async create(input: SaveHeroSlideInput): Promise<HeroSlide> {
    const res = await apiClient.post<HeroSlide>("/hero-slides", input);
    return heroSlideSchema.parse(res.data);
  },

  async update(id: string, input: SaveHeroSlideInput): Promise<HeroSlide> {
    const res = await apiClient.patch<HeroSlide>(`/hero-slides/${id}`, input);
    return heroSlideSchema.parse(res.data);
  },

  async setStatus(id: string, status: HeroSlideStatusValue): Promise<HeroSlide> {
    const res = await apiClient.patch<HeroSlide>(`/hero-slides/${id}`, { status });
    return heroSlideSchema.parse(res.data);
  },
};

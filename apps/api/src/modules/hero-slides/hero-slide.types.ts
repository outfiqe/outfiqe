import type { ResponsiveImage } from "@outfiqe/types";

import type { HeroSlideStatus, HeroTitleTone } from "#generated/prisma/enums.js";
import type { ImageAssetForResponsiveImage } from "#lib/responsive-image.utils.js";

export type HeroSlideRecord = {
  id: string;
  tag: string;
  title: string;
  description: string;
  imageUrl: string | null;
  imageAssetId: string | null;
  focusX: number;
  focusY: number;
  phoneImageUrl: string | null;
  phoneImageAssetId: string | null;
  titleTone: HeroTitleTone;
  isSponsored: boolean;
  ctaLabel: string;
  ctaHref: string;
  status: HeroSlideStatus;
  sortOrder: number;
  createdAt: Date;
  updatedAt: Date;
};

export type HeroSlideForPublic = HeroSlideRecord & {
  imageAsset: ImageAssetForResponsiveImage | null;
  phoneImageAsset: ImageAssetForResponsiveImage | null;
};

export type CreateHeroSlideInput = {
  tag: string;
  title: string;
  description: string;
  imageUrl?: string;
  imageAssetId?: string | null;
  focusX?: number;
  focusY?: number;
  phoneImageUrl?: string | null;
  phoneImageAssetId?: string | null;
  titleTone?: HeroTitleTone;
  isSponsored?: boolean;
  ctaLabel: string;
  ctaHref: string;
  status?: HeroSlideStatus;
  sortOrder?: number;
};

export type UpdateHeroSlideInput = Partial<CreateHeroSlideInput>;

export type PublicHeroSlide = {
  id: string;
  tag: string;
  title: string;
  description: string;
  imageUrl: string | null;
  image: ResponsiveImage | null;
  focusX: number;
  focusY: number;
  phoneImage: ResponsiveImage | null;
  titleTone: HeroTitleTone;
  isSponsored: boolean;
  ctaLabel: string;
  ctaHref: string;
};

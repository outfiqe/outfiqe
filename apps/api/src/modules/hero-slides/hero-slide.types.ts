import type { ResponsiveImage } from "@outfiqe/types";

import type { HeroSlideStatus, HeroTitleTone } from "#generated/prisma/enums.js";
import type { ImageAssetForResponsiveImage } from "#lib/responsive-image.utils.js";
import type { PublicProduct } from "#modules/products/product.types.js";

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
  productIds: string[];
};

export type AdminHeroProduct = { id: string; name: string; brand: string; price: number };

export type AdminHeroSlide = HeroSlideRecord & { products: AdminHeroProduct[] };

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
  productIds?: string[];
  ctaLabel: string;
  ctaHref: string;
  status?: HeroSlideStatus;
  sortOrder?: number;
};

export type UpdateHeroSlideInput = Partial<CreateHeroSlideInput>;

export type PublicHeroProduct = Pick<
  PublicProduct,
  "id" | "name" | "imageUrl" | "image" | "price" | "effectivePrice" | "discountPercent"
>;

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
  products: PublicHeroProduct[];
  ctaLabel: string;
  ctaHref: string;
};

import { toResponsiveImage } from "#lib/responsive-image.utils.js";

import type { HeroSlideForPublic, PublicHeroSlide } from "./hero-slide.types.js";

export const toPublicHeroSlide = (slide: HeroSlideForPublic): PublicHeroSlide => ({
  id: slide.id,
  tag: slide.tag,
  title: slide.title,
  description: slide.description,
  imageUrl: slide.imageUrl,
  image: slide.imageUrl ? toResponsiveImage(slide.imageUrl, slide.imageAsset) : null,
  focusX: slide.focusX,
  focusY: slide.focusY,
  phoneImage: slide.phoneImageUrl
    ? toResponsiveImage(slide.phoneImageUrl, slide.phoneImageAsset)
    : null,
  titleTone: slide.titleTone,
  isSponsored: slide.isSponsored,
  ctaLabel: slide.ctaLabel,
  ctaHref: slide.ctaHref,
});

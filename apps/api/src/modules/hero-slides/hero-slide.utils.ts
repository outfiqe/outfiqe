import { toResponsiveImage } from "#lib/responsive-image.utils.js";
import type { PublicProduct } from "#modules/products/product.types.js";

import type { HeroSlideForPublic, PublicHeroProduct, PublicHeroSlide } from "./hero-slide.types.js";

const toPublicHeroProduct = ({
  id,
  name,
  imageUrl,
  image,
  price,
  effectivePrice,
  discountPercent,
}: PublicProduct): PublicHeroProduct => ({
  id,
  name,
  imageUrl,
  image,
  price,
  effectivePrice,
  discountPercent,
});

export const toPublicHeroSlide = (
  slide: HeroSlideForPublic,
  sellableProductsById: Map<string, PublicProduct>,
): PublicHeroSlide => ({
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
  products: slide.productIds
    .map((productId) => sellableProductsById.get(productId))
    .filter((product) => product !== undefined)
    .map(toPublicHeroProduct),
  ctaLabel: slide.ctaLabel,
  ctaHref: slide.ctaHref,
});

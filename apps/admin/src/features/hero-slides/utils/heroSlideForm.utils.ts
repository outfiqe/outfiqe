import type { SaveHeroSlideInput } from "../api/heroSlidesApi";
import type { HeroSlide } from "../api/heroSlidesSchemas";
import type { HeroSlideFormValues } from "../schemas/heroSlideForm.schema";

export const toHeroSlideFormValues = ({
  tag,
  title,
  description,
  ctaLabel,
  ctaHref,
  imageUrl,
  imageAssetId,
  focusX,
  focusY,
  phoneImageUrl,
  phoneImageAssetId,
  titleTone,
  isSponsored,
  products,
}: HeroSlide): HeroSlideFormValues => ({
  tag,
  title,
  description,
  ctaLabel,
  ctaHref,
  imageUrl,
  imageAssetId,
  focusX,
  focusY,
  phoneImageUrl,
  phoneImageAssetId,
  titleTone,
  isSponsored,
  products,
});

export const toSaveHeroSlideInput = ({
  imageUrl,
  imageAssetId,
  products,
  ...slide
}: HeroSlideFormValues): SaveHeroSlideInput => ({
  ...slide,
  imageUrl: imageUrl ?? undefined,
  imageAssetId: imageAssetId ?? undefined,
  productIds: products.map(({ id }) => id),
});

import { toFocusObjectPosition } from "@outfiqe/utils";

import { AppImage, SOURCE_MIME_TYPE } from "@/shared/components/AppImage";

import type { PublicHeroSlide } from "../api/heroSlideSchemas";
import { PHONE_MEDIA_QUERY } from "../constants/heroLayout";

const CROPPED_PHOTO_SIZES = `${PHONE_MEDIA_QUERY} 250vw, 100vw`;
const FULL_WIDTH_PHOTO_SIZES = "100vw";

type HeroPhotoProps = Pick<PublicHeroSlide, "image" | "phoneImage" | "focusX" | "focusY"> & {
  imageUrl: string;
  isFirstSlide: boolean;
};

export const HeroPhoto = ({
  imageUrl,
  image,
  phoneImage,
  focusX,
  focusY,
  isFirstSlide,
}: HeroPhotoProps) => {
  const focusStyle = { objectPosition: toFocusObjectPosition({ focusX, focusY }) };

  if (!phoneImage) {
    return (
      <AppImage
        src={imageUrl}
        image={image}
        alt=""
        fill
        sizes={CROPPED_PHOTO_SIZES}
        eager={isFirstSlide}
        style={focusStyle}
      />
    );
  }

  return (
    <picture>
      {phoneImage.sources.map(({ format, srcSet }) => (
        <source
          key={format}
          media={PHONE_MEDIA_QUERY}
          type={SOURCE_MIME_TYPE[format]}
          srcSet={srcSet}
          sizes={FULL_WIDTH_PHOTO_SIZES}
        />
      ))}
      <source media={PHONE_MEDIA_QUERY} srcSet={phoneImage.url} />
      {image?.sources.map(({ format, srcSet }) => (
        <source
          key={format}
          type={SOURCE_MIME_TYPE[format]}
          srcSet={srcSet}
          sizes={FULL_WIDTH_PHOTO_SIZES}
        />
      ))}
      <img
        src={imageUrl}
        alt=""
        decoding="async"
        loading={isFirstSlide ? "eager" : "lazy"}
        fetchPriority={isFirstSlide ? "high" : undefined}
        style={focusStyle}
        className="absolute inset-0 size-full object-cover max-sm:object-center!"
      />
    </picture>
  );
};

import { Button } from "@outfiqe/design-system";
import { ArrowRight } from "lucide-react";
import Link from "next/link";

import { cn } from "@/shared/lib/cn";

import type { PublicHeroSlide } from "../api/heroSlideSchemas";
import { HERO_HEIGHT_CLASS } from "../constants/heroLayout";
import { HeroPhoto } from "./HeroPhoto";
import { HeroProductCards } from "./HeroProductCards";
import { HeroSlideTitle } from "./HeroSlideTitle";

const SPONSORED_LABEL = "Sponsored";

type HeroSlideViewProps = {
  slide: PublicHeroSlide;
  isFirstSlide: boolean;
};

export const HeroSlideView = ({ slide, isFirstSlide }: HeroSlideViewProps) => {
  const { tag, title, description, imageUrl, titleTone, isSponsored, products } = slide;
  const hasBrightPhoto = titleTone === "DARK_FIRST_LINE";

  return (
    <div
      className={cn(
        "relative flex items-end justify-between gap-6 overflow-hidden px-6 pb-16 pt-20 sm:items-center sm:pb-14 sm:pt-24 lg:px-10",
        HERO_HEIGHT_CLASS,
      )}
    >
      {imageUrl ? (
        <div className="absolute inset-0">
          <HeroPhoto {...slide} imageUrl={imageUrl} isFirstSlide={isFirstSlide} />
        </div>
      ) : (
        <div
          aria-hidden
          className="absolute inset-0 bg-linear-to-r from-[#0a2b30] via-[#125e6b] to-primary"
        />
      )}
      <div
        aria-hidden
        className={cn(
          "absolute inset-0 bg-linear-to-r from-black/60 via-black/25 to-transparent",
          hasBrightPhoto && "sm:hidden",
        )}
      />
      <div
        aria-hidden
        className="absolute inset-x-0 bottom-0 h-1/4 bg-linear-to-t from-background from-10% to-transparent sm:h-2/5"
      />

      <div className="relative min-w-0">
        <p className="inline-flex max-w-full items-center gap-1.5 rounded-full bg-background/80 px-3 py-1 text-xs font-semibold text-foreground">
          <span className="truncate">{tag}</span>
          {isSponsored && (
            <span className="shrink-0 font-normal before:mr-1.5 before:content-['·']">
              {SPONSORED_LABEL}
            </span>
          )}
        </p>
        <HeroSlideTitle title={title} isPageHeading={isFirstSlide} tone={titleTone} />
        <p
          className={cn(
            "mt-3 line-clamp-2 max-w-md text-sm text-white drop-shadow-sm sm:text-base",
            hasBrightPhoto && "sm:text-neutral-900 sm:drop-shadow-none",
          )}
        >
          {description}
        </p>
        <Button className="mt-4" asChild>
          <Link href={slide.ctaHref}>
            {slide.ctaLabel}
            <ArrowRight className="size-4" />
          </Link>
        </Button>
      </div>

      {products.length > 0 && (
        <div className="relative">
          <HeroProductCards products={products} />
        </div>
      )}
    </div>
  );
};

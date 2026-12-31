"use client";

import {
  Carousel,
  type CarouselApi,
  CarouselContent,
  CarouselItem,
  useMediaQuery,
} from "@outfiqe/design-system";
import Autoplay from "embla-carousel-autoplay";
import { useReducedMotion } from "motion/react";
import { useEffect, useState } from "react";

import type { PublicHeroSlide } from "../api/heroSlideSchemas";
import {
  HERO_PULLS_NEXT_SECTION_UP_CLASS,
  LARGER_THAN_PHONE_MEDIA_QUERY,
} from "../constants/heroLayout";
import { useHeroAutoplay } from "../hooks/useHeroAutoplay";
import { HeroCarouselControls } from "./HeroCarouselControls";
import { HeroSlideView } from "./HeroSlideView";

const FIRST_SLIDE_INDEX = 0;
const AUTOPLAY_DELAY_MS = 7000;

type HeroCarouselProps = {
  slides: PublicHeroSlide[];
};

export const HeroCarousel = ({ slides }: HeroCarouselProps) => {
  const [api, setApi] = useState<CarouselApi>();
  const [selectedIndex, setSelectedIndex] = useState(FIRST_SLIDE_INDEX);
  const hasMultipleSlides = slides.length > 1;
  const prefersReducedMotion = useReducedMotion();
  const isLargerThanPhone = useMediaQuery(LARGER_THAN_PHONE_MEDIA_QUERY);
  const [autoplayPlugin] = useState(() =>
    Autoplay({ delay: AUTOPLAY_DELAY_MS, playOnInit: false, stopOnFocusIn: true }),
  );
  const { isPlaying, toggleAutoplay, hoverPauseHandlers } = useHeroAutoplay(
    api,
    hasMultipleSlides && isLargerThanPhone && prefersReducedMotion === false,
  );

  useEffect(() => {
    if (!api) return;
    const onSelect = () => setSelectedIndex(api.selectedScrollSnap());
    queueMicrotask(onSelect);
    api.on("select", onSelect);
    return () => {
      api.off("select", onSelect);
    };
  }, [api]);

  return (
    <section
      aria-label="Highlights"
      className={HERO_PULLS_NEXT_SECTION_UP_CLASS}
      {...hoverPauseHandlers}
    >
      <Carousel
        opts={{ loop: hasMultipleSlides }}
        plugins={[autoplayPlugin]}
        setApi={setApi}
        className="overflow-hidden"
      >
        <CarouselContent className="ml-0">
          {slides.map((slide, index) => (
            <CarouselItem key={slide.id} inert={index !== selectedIndex} className="pl-0">
              <HeroSlideView slide={slide} isFirstSlide={index === FIRST_SLIDE_INDEX} />
            </CarouselItem>
          ))}
        </CarouselContent>

        {hasMultipleSlides && (
          <HeroCarouselControls
            selectedIndex={selectedIndex}
            slideCount={slides.length}
            isPlaying={isPlaying}
            onToggleAutoplay={toggleAutoplay}
            onShowPrevious={() => api?.scrollPrev()}
            onShowNext={() => api?.scrollNext()}
          />
        )}
      </Carousel>
    </section>
  );
};

import { getHeroSlidesServer } from "../api/getHeroSlidesServer";
import { HeroCarousel } from "./HeroCarousel";

const CLEARS_FLOATING_HEADER_CLASS = "h-20";

export const Hero = async () => {
  const slides = await getHeroSlidesServer();
  if (slides.length === 0) return <div aria-hidden className={CLEARS_FLOATING_HEADER_CLASS} />;

  return <HeroCarousel slides={slides} />;
};

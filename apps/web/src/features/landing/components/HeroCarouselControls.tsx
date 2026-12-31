import { Button } from "@outfiqe/design-system";
import { ChevronLeft, ChevronRight, Pause, Play } from "lucide-react";

const COUNTER_DIGITS = 2;

const toCounterText = (slideNumber: number): string =>
  String(slideNumber).padStart(COUNTER_DIGITS, "0");

type HeroCarouselControlsProps = {
  selectedIndex: number;
  slideCount: number;
  isPlaying: boolean;
  onToggleAutoplay: () => void;
  onShowPrevious: () => void;
  onShowNext: () => void;
};

export const HeroCarouselControls = ({
  selectedIndex,
  slideCount,
  isPlaying,
  onToggleAutoplay,
  onShowPrevious,
  onShowNext,
}: HeroCarouselControlsProps) => (
  <div className="absolute right-6 top-24 z-20 lg:right-10">
    <div className="sr-only has-focus-visible:not-sr-only">
      <div className="flex items-center rounded-full border border-border/60 bg-background/70 p-1 pl-3 text-foreground backdrop-blur-lg">
        <span className="mr-1 text-xs tabular-nums">
          <span className="sr-only">Slide </span>
          <strong>{toCounterText(selectedIndex + 1)}</strong>
          <span aria-hidden> / </span>
          <span className="sr-only"> of </span>
          {toCounterText(slideCount)}
        </span>
        <Button
          variant="ghost"
          size="icon"
          onClick={onShowPrevious}
          aria-label="Previous slide"
          className="size-9"
        >
          <ChevronLeft className="size-4" />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          onClick={onShowNext}
          aria-label="Next slide"
          className="size-9"
        >
          <ChevronRight className="size-4" />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          onClick={onToggleAutoplay}
          aria-label={isPlaying ? "Pause slideshow" : "Play slideshow"}
          className="hidden size-9 sm:inline-flex"
        >
          {isPlaying ? <Pause className="size-4" /> : <Play className="size-4" />}
        </Button>
      </div>
    </div>
  </div>
);

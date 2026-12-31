"use client";

import { useEffect, useState } from "react";

type AutoplayControls = {
  play: () => void;
  stop: () => void;
  isPlaying: () => boolean;
};

type AutoplayEvent = "autoplay:play" | "autoplay:stop";

export type HeroCarouselControls = {
  on(event: AutoplayEvent, listener: () => void): unknown;
  off(event: AutoplayEvent, listener: () => void): unknown;
  plugins(): { autoplay?: AutoplayControls };
};

export const useHeroAutoplay = (
  carousel: HeroCarouselControls | undefined,
  canAutoplay: boolean,
) => {
  const [isPlaying, setIsPlaying] = useState(false);
  const [isHovered, setIsHovered] = useState(false);
  const [isPausedByVisitor, setIsPausedByVisitor] = useState(false);
  const shouldPlay = canAutoplay && !isHovered && !isPausedByVisitor;

  useEffect(() => {
    const autoplay = carousel?.plugins().autoplay;
    if (!carousel || !autoplay) return;

    const syncPlayingState = () => setIsPlaying(autoplay.isPlaying());
    carousel.on("autoplay:play", syncPlayingState);
    carousel.on("autoplay:stop", syncPlayingState);
    if (shouldPlay) autoplay.play();
    else autoplay.stop();
    syncPlayingState();

    return () => {
      carousel.off("autoplay:play", syncPlayingState);
      carousel.off("autoplay:stop", syncPlayingState);
    };
  }, [carousel, shouldPlay]);

  const toggleAutoplay = () => {
    const autoplay = carousel?.plugins().autoplay;
    if (!autoplay) return;
    const wasPlaying = autoplay.isPlaying();
    setIsPausedByVisitor(wasPlaying);
    if (wasPlaying) autoplay.stop();
    else autoplay.play();
  };

  const hoverPauseHandlers = {
    onMouseEnter: () => setIsHovered(true),
    onMouseLeave: () => setIsHovered(false),
  };

  return { isPlaying, toggleAutoplay, hoverPauseHandlers };
};

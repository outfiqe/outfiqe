"use client";

import { type TourPlayback, useTourPlayback } from "@outfiqe/hooks";
import type { TourKey } from "@outfiqe/types";
import { usePathname, useSearchParams } from "next/navigation";
import { useCallback, useEffect } from "react";

import { TOUR_REPLAY_QUERY_PARAM } from "../constants/tourReplay";
import { useTourLaunch } from "../context/TourLaunchContext";
import { useRecordTourOutcome } from "./useRecordTourOutcome";
import { useTourProgress } from "./useTourProgress";

export const useTourController = (
  tourKey: TourKey,
  version: number,
  isEligible: boolean,
): TourPlayback => {
  const savedProgress = useTourProgress();
  const saveOutcome = useRecordTourOutcome();
  const { finishTourLoading } = useTourLaunch();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const clearReplayRequest = useCallback(() => {
    const remainingParams = new URLSearchParams(searchParams);
    remainingParams.delete(TOUR_REPLAY_QUERY_PARAM);
    const query = remainingParams.toString();
    window.history.replaceState(null, "", `${pathname}${query ? `?${query}` : ""}`);
  }, [pathname, searchParams]);

  const playback = useTourPlayback({
    tourKey,
    version,
    isEligible,
    savedProgress,
    saveOutcome,
    isReplayRequested: searchParams.get(TOUR_REPLAY_QUERY_PARAM) === tourKey,
    clearReplayRequest,
  });
  const { isOpen } = playback;

  useEffect(() => {
    if (isOpen) finishTourLoading();
  }, [isOpen, finishTourLoading]);

  return playback;
};

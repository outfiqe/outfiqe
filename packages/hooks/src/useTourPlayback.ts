"use client";

import { hasSeenTour, TOUR_OUTCOME } from "@outfiqe/client";
import type { TourCloseReason } from "@outfiqe/design-system";
import type { TourKey, TourOutcome } from "@outfiqe/types";
import { useEffect, useState } from "react";

import type { useSavedTourProgress, useSaveTourOutcome } from "./useTourProgress";

const FIRST_STEP_INDEX = 0;

const OUTCOME_BY_CLOSE_REASON: Record<TourCloseReason, TourOutcome> = {
  completed: TOUR_OUTCOME.COMPLETED,
  dismissed: TOUR_OUTCOME.DISMISSED,
};

export type TourPlaybackOptions = {
  tourKey: TourKey;
  version: number;
  isEligible: boolean;
  savedProgress: ReturnType<typeof useSavedTourProgress>;
  saveOutcome: ReturnType<typeof useSaveTourOutcome>;
  isReplayRequested: boolean;
  clearReplayRequest: () => void;
};

export type TourPlayback = {
  isOpen: boolean;
  stepIndex: number;
  setStepIndex: (nextStepIndex: number) => void;
  closeTour: (reason: TourCloseReason) => void;
};

export const useTourPlayback = ({
  tourKey,
  version,
  isEligible,
  savedProgress: { data: tourProgress, isSuccess: isProgressLoaded },
  saveOutcome,
  isReplayRequested,
  clearReplayRequest,
}: TourPlaybackOptions): TourPlayback => {
  const [stepIndex, setStepIndex] = useState(FIRST_STEP_INDEX);
  const [isReplaying, setIsReplaying] = useState(false);
  const [hasClosedThisVisit, setHasClosedThisVisit] = useState(false);
  const [wasReplayRequested, setWasReplayRequested] = useState(false);

  const hasSeenCurrentVersion =
    isProgressLoaded && hasSeenTour(tourProgress.tours, tourKey, version);
  const shouldStartAutomatically =
    isProgressLoaded && !hasSeenCurrentVersion && !hasClosedThisVisit;
  const isOpen = isEligible && (isReplaying || shouldStartAutomatically);

  if (isReplayRequested !== wasReplayRequested) {
    setWasReplayRequested(isReplayRequested);
    if (isReplayRequested) {
      setStepIndex(FIRST_STEP_INDEX);
      setIsReplaying(true);
    }
  }

  useEffect(() => {
    if (isReplayRequested) clearReplayRequest();
  }, [isReplayRequested, clearReplayRequest]);

  const closeTour = (reason: TourCloseReason) => {
    setIsReplaying(false);
    setHasClosedThisVisit(true);
    setStepIndex(FIRST_STEP_INDEX);
    if (hasSeenCurrentVersion) return;
    saveOutcome.mutate({ tourKey, version, outcome: OUTCOME_BY_CLOSE_REASON[reason] });
  };

  return { isOpen, stepIndex, setStepIndex, closeTour };
};

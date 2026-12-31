import { type TourPlayback, useTourPlayback } from "@outfiqe/hooks";
import type { TourKey } from "@outfiqe/types";

import { oneOfFilter, useSearchFilter } from "@/lib/useSearchFilter";

import { useRecordTourOutcome } from "./useRecordTourOutcome";
import { useTourProgress } from "./useTourProgress";

const NOT_REPLAYING_VALUE = "";

export const useTourController = (
  tourKey: TourKey,
  version: number,
  isEligible: boolean,
): TourPlayback => {
  const savedProgress = useTourProgress();
  const saveOutcome = useRecordTourOutcome();
  const [requestedTourKey, setRequestedTourKey] = useSearchFilter(
    "tour",
    oneOfFilter([tourKey], NOT_REPLAYING_VALUE),
  );

  return useTourPlayback({
    tourKey,
    version,
    isEligible,
    savedProgress,
    saveOutcome,
    isReplayRequested: requestedTourKey === tourKey,
    clearReplayRequest: () => setRequestedTourKey(NOT_REPLAYING_VALUE),
  });
};

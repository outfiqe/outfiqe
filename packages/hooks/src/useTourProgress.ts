"use client";

import {
  type RecordTourOutcomeInput,
  type TourProgressList,
  type ToursApi,
  withRecordedOutcome,
} from "@outfiqe/client";
import { useQuery, useQueryClient } from "@tanstack/react-query";

import { useApiMutation } from "./useApiMutation";

const TOUR_PROGRESS_QUERY_KEY = ["tour-progress", "mine"] as const;

export const useSavedTourProgress = (toursApi: ToursApi, isSignedIn: boolean) =>
  useQuery({
    queryKey: TOUR_PROGRESS_QUERY_KEY,
    queryFn: () => toursApi.listMine(),
    enabled: isSignedIn,
    staleTime: Infinity,
  });

export const useSaveTourOutcome = (toursApi: ToursApi) => {
  const queryClient = useQueryClient();

  return useApiMutation({
    mutationFn: (recordedOutcome: RecordTourOutcomeInput) =>
      toursApi.recordOutcome(recordedOutcome),
    onMutate: async (recordedOutcome: RecordTourOutcomeInput) => {
      await queryClient.cancelQueries({ queryKey: TOUR_PROGRESS_QUERY_KEY });
      queryClient.setQueryData<TourProgressList>(TOUR_PROGRESS_QUERY_KEY, (savedProgress) =>
        withRecordedOutcome(savedProgress, recordedOutcome, new Date()),
      );
    },
  });
};

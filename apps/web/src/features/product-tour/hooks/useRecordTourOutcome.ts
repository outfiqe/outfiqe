"use client";

import { useSaveTourOutcome } from "@outfiqe/hooks";

import { toursApi } from "../api/toursApi";

export const useRecordTourOutcome = () => useSaveTourOutcome(toursApi);

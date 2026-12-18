"use client";

import { skipToken, useQuery } from "@tanstack/react-query";

import { locationApi } from "../api/locationApi";
import { LOCATION_QUERY_KEY, LOCATION_TREE_STALE_TIME_MS } from "../constants/location.constants";

export const useLocationView = (locationId: string | null) =>
  useQuery({
    queryKey: [LOCATION_QUERY_KEY, "view", locationId],
    queryFn: locationId === null ? skipToken : () => locationApi.get(locationId),
    staleTime: LOCATION_TREE_STALE_TIME_MS,
  });

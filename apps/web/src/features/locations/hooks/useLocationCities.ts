"use client";

import { skipToken, useQuery } from "@tanstack/react-query";

import { locationApi } from "../api/locationApi";
import { LOCATION_QUERY_KEY, LOCATION_TREE_STALE_TIME_MS } from "../constants/location.constants";

export const useLocationCities = (provinceId: string | null) =>
  useQuery({
    queryKey: [LOCATION_QUERY_KEY, "cities", provinceId],
    queryFn: provinceId === null ? skipToken : () => locationApi.listCities(provinceId),
    staleTime: LOCATION_TREE_STALE_TIME_MS,
  });

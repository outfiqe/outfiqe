"use client";

import { useQuery } from "@tanstack/react-query";

import { locationApi } from "../api/locationApi";
import { LOCATION_QUERY_KEY } from "../constants/location.constants";

export const useLocationSearch = (query: string, enabled: boolean) =>
  useQuery({
    queryKey: [LOCATION_QUERY_KEY, "search", query],
    queryFn: () => locationApi.search(query),
    enabled,
  });

"use client";

import { useQuery } from "@tanstack/react-query";

import { locationApi } from "../api/locationApi";
import {
  LOCATION_QUERY_KEY,
  LOCATION_TREE_STALE_TIME_MS,
  ROOT_LOCATION_PARENT_KEY,
} from "../constants/location.constants";

export const useLocationChildren = (parentId: string | null) =>
  useQuery({
    queryKey: [LOCATION_QUERY_KEY, "children", parentId ?? ROOT_LOCATION_PARENT_KEY],
    queryFn: () => locationApi.listChildren(parentId),
    staleTime: LOCATION_TREE_STALE_TIME_MS,
  });

import { useQuery } from "@tanstack/react-query";

import { pickupLocationsApi } from "../api/pickupLocationsApi";

export const PICKUP_LOCATIONS_QUERY_KEY = ["brand-pickup-locations"] as const;

export const usePickupLocations = (isEnabled = true) =>
  useQuery({
    queryKey: PICKUP_LOCATIONS_QUERY_KEY,
    queryFn: () => pickupLocationsApi.list(),
    enabled: isEnabled,
  });

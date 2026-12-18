import { useApiMutation } from "@outfiqe/hooks";

import { pickupLocationsApi } from "../api/pickupLocationsApi";
import type { PickupLocationRequestBody } from "../api/pickupLocationsSchemas";
import { PICKUP_LOCATIONS_QUERY_KEY } from "./usePickupLocations";

const refreshedKeys = [PICKUP_LOCATIONS_QUERY_KEY];

export const useSavePickupLocation = (locationId: string | null) =>
  useApiMutation({
    mutationFn: (body: PickupLocationRequestBody) =>
      locationId === null
        ? pickupLocationsApi.create(body)
        : pickupLocationsApi.update(locationId, body),
    invalidateKeys: refreshedKeys,
    successMessage: "Pickup location saved",
  });

export const useMakePickupLocationDefault = () =>
  useApiMutation({
    mutationFn: (locationId: string) => pickupLocationsApi.makeDefault(locationId),
    invalidateKeys: refreshedKeys,
    successMessage: "Main pickup location changed",
  });

export const useRemovePickupLocation = () =>
  useApiMutation({
    mutationFn: (locationId: string) => pickupLocationsApi.remove(locationId),
    invalidateKeys: refreshedKeys,
    successMessage: "Pickup location removed",
  });

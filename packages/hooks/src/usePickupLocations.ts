"use client";

import type { PickupLocationRequestBody, PickupLocationsApi } from "@outfiqe/client";
import { useQuery } from "@tanstack/react-query";

import { useApiMutation } from "./useApiMutation";

const PICKUP_LOCATIONS_QUERY_KEY = ["brand-pickup-locations"] as const;
const REFRESHED_QUERY_KEYS = [PICKUP_LOCATIONS_QUERY_KEY];

export const useSavedPickupLocations = (
  pickupLocationsApi: PickupLocationsApi,
  isEnabled: boolean,
) =>
  useQuery({
    queryKey: PICKUP_LOCATIONS_QUERY_KEY,
    queryFn: () => pickupLocationsApi.list(),
    enabled: isEnabled,
  });

export const useSavePickupLocation = (
  pickupLocationsApi: PickupLocationsApi,
  locationId: string | null,
) =>
  useApiMutation({
    mutationFn: (body: PickupLocationRequestBody) =>
      locationId === null
        ? pickupLocationsApi.create(body)
        : pickupLocationsApi.update(locationId, body),
    invalidateKeys: REFRESHED_QUERY_KEYS,
    successMessage: "Pickup location saved",
  });

export const useMakePickupLocationDefault = (pickupLocationsApi: PickupLocationsApi) =>
  useApiMutation({
    mutationFn: (locationId: string) => pickupLocationsApi.makeDefault(locationId),
    invalidateKeys: REFRESHED_QUERY_KEYS,
    successMessage: "Main pickup location changed",
  });

export const useRemovePickupLocation = (pickupLocationsApi: PickupLocationsApi) =>
  useApiMutation({
    mutationFn: (locationId: string) => pickupLocationsApi.remove(locationId),
    invalidateKeys: REFRESHED_QUERY_KEYS,
    successMessage: "Pickup location removed",
  });

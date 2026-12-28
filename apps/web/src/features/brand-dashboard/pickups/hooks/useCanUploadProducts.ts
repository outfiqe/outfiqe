"use client";

import { hasCoveredMainPickupLocation } from "@outfiqe/utils";

import { usePickupLocations } from "./usePickupLocations";

export const useCanUploadProducts = () => {
  const { data: pickupLocations, isSuccess } = usePickupLocations();
  const needsCoveredPickupLocation =
    isSuccess && !hasCoveredMainPickupLocation(pickupLocations ?? []);
  return { canUploadProducts: !needsCoveredPickupLocation, needsCoveredPickupLocation };
};

"use client";

import { useSavedPickupLocations } from "@outfiqe/hooks";

import { useAuth } from "@/features/auth";

import { pickupLocationsApi } from "../api/pickupLocationsApi";

export const usePickupLocations = () => {
  const { isAuthenticated } = useAuth();

  return useSavedPickupLocations(pickupLocationsApi, isAuthenticated);
};

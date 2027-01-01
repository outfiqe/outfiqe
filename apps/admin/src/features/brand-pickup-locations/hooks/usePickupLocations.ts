import { useSavedPickupLocations } from "@outfiqe/hooks";

import { pickupLocationsApi } from "../api/pickupLocationsApi";

export const usePickupLocations = (isEnabled = true) =>
  useSavedPickupLocations(pickupLocationsApi, isEnabled);

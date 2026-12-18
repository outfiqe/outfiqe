import type { PickupLocation } from "../api/pickupLocationSchemas";

export const hasCoveredMainPickupLocation = (pickupLocations: readonly PickupLocation[]): boolean =>
  pickupLocations.some(
    ({ isDefault, isCoveredByOutfiqePickup }) => isDefault && isCoveredByOutfiqePickup,
  );

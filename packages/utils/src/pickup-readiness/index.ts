export const PICKUP_ADDRESS_REQUIRED_MESSAGE =
  "Outfiqe picks up and delivers every order. Make a pickup location inside an Outfiqe pickup area your main one before you add products.";

type PickupReadinessLocation = { isDefault: boolean; isCoveredByOutfiqePickup: boolean };

export const hasCoveredMainPickupLocation = (
  pickupLocations: readonly PickupReadinessLocation[],
): boolean =>
  pickupLocations.some(
    ({ isDefault, isCoveredByOutfiqePickup }) => isDefault && isCoveredByOutfiqePickup,
  );

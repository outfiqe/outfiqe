import type { PickupPlace } from "@outfiqe/client";

import type { SelectedLocation } from "@/features/locations";

export const toSelectedLocations = (place: PickupPlace | null | undefined): SelectedLocation[] =>
  place ? [{ id: place.locationId, label: place.label }] : [];

export const toPickupPlace = (selectedLocations: SelectedLocation[]): PickupPlace | null => {
  const latestLocation = selectedLocations.at(-1);
  return latestLocation ? { locationId: latestLocation.id, label: latestLocation.label } : null;
};

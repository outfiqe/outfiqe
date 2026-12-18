import type { SelectedLocation } from "@/features/locations";

import type { PickupLocation, PickupLocationRequestBody } from "../api/pickupLocationsSchemas";
import type { PickupLocationFormValues } from "../schemas/pickupLocationForm.schema";

const MAP_PIN_PATTERN = /^\s*(-?\d{1,2}(?:\.\d+)?)\s*,\s*(-?\d{1,3}(?:\.\d+)?)\s*$/;
const MAX_LATITUDE = 90;
const MAX_LONGITUDE = 180;

type MapPin = { latitude: number; longitude: number };

export const parseMapPin = (mapPin: string): MapPin | null => {
  const match = MAP_PIN_PATTERN.exec(mapPin);
  if (!match) return null;
  const latitude = Number(match[1]);
  const longitude = Number(match[2]);
  const isOnTheMap = Math.abs(latitude) <= MAX_LATITUDE && Math.abs(longitude) <= MAX_LONGITUDE;
  return isOnTheMap ? { latitude, longitude } : null;
};

export const formatMapPin = ({
  latitude,
  longitude,
}: Pick<PickupLocation, "latitude" | "longitude">): string =>
  latitude === null || longitude === null ? "" : `${latitude}, ${longitude}`;

export const googleMapsLinkFor = ({ latitude, longitude }: MapPin): string =>
  `https://www.google.com/maps/search/?api=1&query=${latitude},${longitude}`;

const emptyToNull = (text: string): string | null => (text === "" ? null : text);

export const keepOnlyLatestLocation = (selectedLocations: SelectedLocation[]): SelectedLocation[] =>
  selectedLocations.slice(-1);

export const toPickupLocationFormValues = (
  pickupLocation: PickupLocation | undefined,
): PickupLocationFormValues => ({
  label: pickupLocation?.label ?? "",
  contactName: pickupLocation?.contactName ?? "",
  contactPhone: pickupLocation?.contactPhone ?? "",
  address: pickupLocation?.address ?? "",
  locations: pickupLocation?.locationId
    ? [{ id: pickupLocation.locationId, label: pickupLocation.city }]
    : [],
  landmark: pickupLocation?.landmark ?? "",
  mapPin: pickupLocation ? formatMapPin(pickupLocation) : "",
  openingNote: pickupLocation?.openingNote ?? "",
});

export const toPickupLocationRequestBody = ({
  locations,
  mapPin,
  landmark,
  openingNote,
  ...pickupFields
}: PickupLocationFormValues): PickupLocationRequestBody => {
  const parsedMapPin = parseMapPin(mapPin);
  return {
    ...pickupFields,
    locationId: locations[0]?.id ?? "",
    landmark: emptyToNull(landmark),
    openingNote: emptyToNull(openingNote),
    latitude: parsedMapPin?.latitude ?? null,
    longitude: parsedMapPin?.longitude ?? null,
  };
};

import { z } from "zod";

import type { PickupLocation, PickupLocationRequestBody } from "./pickupLocationSchemas";

export const PICKUP_LOCATION_FIELD_LIMIT = {
  LABEL_MAX: 60,
  CONTACT_NAME_MAX: 80,
  CONTACT_PHONE_MIN: 5,
  CONTACT_PHONE_MAX: 20,
  ADDRESS_MAX: 200,
  LANDMARK_MAX: 120,
  OPENING_NOTE_MAX: 200,
} as const;

export const MAP_PIN_EXAMPLE = "27.6766, 85.3132";

const MAP_PIN_PATTERN = /^\s*(-?\d{1,2}(?:\.\d+)?)\s*,\s*(-?\d{1,3}(?:\.\d+)?)\s*$/;
const MAX_LATITUDE = 90;
const MAX_LONGITUDE = 180;
const PLACE_REQUIRED_MESSAGE = "Choose where the pickup is";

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

const {
  LABEL_MAX,
  CONTACT_NAME_MAX,
  CONTACT_PHONE_MIN,
  CONTACT_PHONE_MAX,
  ADDRESS_MAX,
  LANDMARK_MAX,
  OPENING_NOTE_MAX,
} = PICKUP_LOCATION_FIELD_LIMIT;

export const pickupLocationFormSchema = z.object({
  label: z.string().trim().min(1, "Give this location a name, like Studio").max(LABEL_MAX),
  contactName: z.string().trim().min(1, "Enter who hands over parcels here").max(CONTACT_NAME_MAX),
  contactPhone: z
    .string()
    .trim()
    .min(CONTACT_PHONE_MIN, "Enter a valid phone number")
    .max(CONTACT_PHONE_MAX),
  address: z.string().trim().min(1, "Enter the street address").max(ADDRESS_MAX),
  place: z.object(
    { locationId: z.string().min(1, PLACE_REQUIRED_MESSAGE), label: z.string() },
    PLACE_REQUIRED_MESSAGE,
  ),
  landmark: z.string().trim().max(LANDMARK_MAX),
  mapPin: z
    .string()
    .trim()
    .refine((mapPin) => mapPin === "" || parseMapPin(mapPin) !== null, {
      message: `Paste the pin as latitude, longitude, for example ${MAP_PIN_EXAMPLE}`,
    }),
  openingNote: z.string().trim().max(OPENING_NOTE_MAX),
});
export type PickupLocationFormValues = z.infer<typeof pickupLocationFormSchema>;
export type PickupPlace = PickupLocationFormValues["place"];

type PickupLocationFormStartValues = Omit<PickupLocationFormValues, "place"> & {
  place?: PickupPlace;
};

const emptyToNull = (text: string): string | null => (text === "" ? null : text);

const EMPTY_FORM: PickupLocationFormStartValues = {
  label: "",
  contactName: "",
  contactPhone: "",
  address: "",
  place: undefined,
  landmark: "",
  mapPin: "",
  openingNote: "",
};

export const toPickupLocationFormValues = (
  pickupLocation: PickupLocation | undefined,
): PickupLocationFormStartValues => {
  if (!pickupLocation) return EMPTY_FORM;

  const { label, contactName, contactPhone, address, locationId, city, landmark, openingNote } =
    pickupLocation;
  return {
    label,
    contactName,
    contactPhone,
    address,
    place: locationId ? { locationId, label: city } : undefined,
    landmark: landmark ?? "",
    mapPin: formatMapPin(pickupLocation),
    openingNote: openingNote ?? "",
  };
};

export const toPickupLocationRequestBody = ({
  place,
  mapPin,
  landmark,
  openingNote,
  ...contactAndAddress
}: PickupLocationFormValues): PickupLocationRequestBody => {
  const parsedMapPin = parseMapPin(mapPin);
  return {
    ...contactAndAddress,
    locationId: place.locationId,
    landmark: emptyToNull(landmark),
    openingNote: emptyToNull(openingNote),
    latitude: parsedMapPin?.latitude ?? null,
    longitude: parsedMapPin?.longitude ?? null,
  };
};

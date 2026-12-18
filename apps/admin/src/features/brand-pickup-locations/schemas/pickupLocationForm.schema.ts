import { z } from "zod";

import { selectedLocationSchema } from "@/features/locations";

import {
  MAP_PIN_EXAMPLE,
  PICKUP_LOCATION_FIELD_LIMIT,
} from "../constants/pickupLocations.constants";
import { parseMapPin } from "../utils/pickupLocationForm.utils";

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
  locations: z.array(selectedLocationSchema).min(1, "Choose where the pickup is"),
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

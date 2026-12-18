import { z } from "zod";

import { buildRequiredLocationSchema } from "@/features/locations";
import { nepalPhoneField } from "@/shared/lib/nepalPhoneField";

export const ADDRESS_LABEL_MAX = 50;
export const ADDRESS_LOCATION_REQUIRED_MESSAGE = "Choose a place";

export const savedAddressSchema = z.object({
  id: z.string(),
  label: z.string().nullable(),
  fullName: z.string(),
  phone: z.string(),
  address: z.string(),
  locationId: z.string().nullable(),
  city: z.string(),
  landmark: z.string().nullable(),
  isDefault: z.boolean(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type Address = z.infer<typeof savedAddressSchema>;

export const savedAddressListSchema = z.array(savedAddressSchema);

export const addressFormSchema = z.object({
  label: z.string().trim().max(ADDRESS_LABEL_MAX),
  fullName: z.string().trim().min(1, "Enter the recipient's full name").max(120),
  phone: nepalPhoneField(),
  address: z.string().trim().min(1, "Enter the delivery address").max(300),
  location: buildRequiredLocationSchema(ADDRESS_LOCATION_REQUIRED_MESSAGE),
  landmark: z.string().trim().max(200),
  isDefault: z.boolean(),
});
export type AddressFormInput = z.infer<typeof addressFormSchema>;

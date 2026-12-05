import { normalizeNepalPhone } from "@outfiqe/utils";
import { z } from "zod";

import { phoneSchema } from "#lib/phone.utils.js";

export const FULL_NAME_MAX = 120;
export const ADDRESS_MAX = 300;
export const LANDMARK_MAX = 200;

export const shippingAddressFields = {
  fullName: z.string().trim().min(1).max(FULL_NAME_MAX),
  phone: z.string().transform(normalizeNepalPhone).pipe(phoneSchema),
  address: z.string().trim().min(1).max(ADDRESS_MAX),
  locationId: z.uuid(),
  landmark: z.string().trim().max(LANDMARK_MAX).optional(),
};

export const shippingAddressSchema = z.object(shippingAddressFields);

export type ShippingAddress = z.infer<typeof shippingAddressSchema>;

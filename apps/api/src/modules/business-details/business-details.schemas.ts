import type { PlatformBusinessDetailField } from "@outfiqe/types";
import { z } from "zod";

import { BUSINESS_DETAIL_MAX_LENGTHS } from "./business-details.constants.js";

const textDetail = (field: PlatformBusinessDetailField) =>
  z.string().trim().max(BUSINESS_DETAIL_MAX_LENGTHS[field]).optional();

const emailDetail = (field: PlatformBusinessDetailField) =>
  z
    .union([z.literal(""), z.email().max(BUSINESS_DETAIL_MAX_LENGTHS[field])], {
      error: "Enter a valid email address.",
    })
    .optional();

export const businessDetailsSchema = z.object({
  legalName: textDetail("legalName"),
  registeredAddress: textDetail("registeredAddress"),
  registrationNumber: textDetail("registrationNumber"),
  registrationAuthority: textDetail("registrationAuthority"),
  panOrVatNumber: textDetail("panOrVatNumber"),
  ecommerceListingNumber: textDetail("ecommerceListingNumber"),
  contactEmail: emailDetail("contactEmail"),
  contactPhone: textDetail("contactPhone"),
  grievanceOfficerName: textDetail("grievanceOfficerName"),
  grievanceOfficerEmail: emailDetail("grievanceOfficerEmail"),
  grievanceOfficerPhone: textDetail("grievanceOfficerPhone"),
  grievanceOfficerAddress: textDetail("grievanceOfficerAddress"),
});

export type BusinessDetailsBody = z.infer<typeof businessDetailsSchema>;

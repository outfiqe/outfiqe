import type { PlatformBusinessDetailField } from "@outfiqe/types";
import { z } from "zod";

const NAME_MAX_LENGTH = 200;
const REFERENCE_MAX_LENGTH = 100;
const ADDRESS_MAX_LENGTH = 500;
const EMAIL_MAX_LENGTH = 254;
const PHONE_MAX_LENGTH = 40;

const textDetail = (maxLength: number) =>
  z.string().trim().max(maxLength, `Use at most ${maxLength} characters.`);

const INVALID_EMAIL_MESSAGE = "Enter a valid email address.";

const emailDetail = z.union([z.literal(""), z.email(INVALID_EMAIL_MESSAGE).max(EMAIL_MAX_LENGTH)], {
  error: INVALID_EMAIL_MESSAGE,
});

export const businessDetailsFormSchema = z.object({
  legalName: textDetail(NAME_MAX_LENGTH),
  registeredAddress: textDetail(ADDRESS_MAX_LENGTH),
  registrationNumber: textDetail(REFERENCE_MAX_LENGTH),
  registrationAuthority: textDetail(NAME_MAX_LENGTH),
  panOrVatNumber: textDetail(REFERENCE_MAX_LENGTH),
  ecommerceListingNumber: textDetail(REFERENCE_MAX_LENGTH),
  contactEmail: emailDetail,
  contactPhone: textDetail(PHONE_MAX_LENGTH),
  grievanceOfficerName: textDetail(NAME_MAX_LENGTH),
  grievanceOfficerEmail: emailDetail,
  grievanceOfficerPhone: textDetail(PHONE_MAX_LENGTH),
  grievanceOfficerAddress: textDetail(ADDRESS_MAX_LENGTH),
}) satisfies z.ZodType<Record<PlatformBusinessDetailField, string>>;
export type BusinessDetailsFormValues = z.infer<typeof businessDetailsFormSchema>;

export const businessDetailsResponseSchema = z.object({
  legalName: z.string().optional(),
  registeredAddress: z.string().optional(),
  registrationNumber: z.string().optional(),
  registrationAuthority: z.string().optional(),
  panOrVatNumber: z.string().optional(),
  ecommerceListingNumber: z.string().optional(),
  contactEmail: z.string().optional(),
  contactPhone: z.string().optional(),
  grievanceOfficerName: z.string().optional(),
  grievanceOfficerEmail: z.string().optional(),
  grievanceOfficerPhone: z.string().optional(),
  grievanceOfficerAddress: z.string().optional(),
});

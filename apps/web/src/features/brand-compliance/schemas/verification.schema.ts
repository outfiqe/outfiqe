import type { BrandVerificationDetails } from "@outfiqe/types";
import { z } from "zod";

import { nepalPhoneField } from "@/shared/lib/nepalPhoneField";

const NAME_MAX_LENGTH = 200;
const REFERENCE_MAX_LENGTH = 100;
const ADDRESS_MAX_LENGTH = 500;
const CONTACT_MAX_LENGTH = 500;
const RETURN_TERMS_MAX_LENGTH = 5_000;

const requiredText = (maxLength: number) =>
  z.string().trim().min(1, "This field is required").max(maxLength, "This is too long");

export const BUSINESS_TYPES = [
  "SOLE_PROPRIETORSHIP",
  "PARTNERSHIP",
  "PRIVATE_LIMITED",
  "PUBLIC_LIMITED",
  "COOPERATIVE",
  "OTHER",
] as const;

export const verificationSchema = z
  .object({
    legalName: requiredText(NAME_MAX_LENGTH),
    businessType: z.enum(BUSINESS_TYPES),
    registrationNumber: requiredText(REFERENCE_MAX_LENGTH),
    registrationAuthority: requiredText(NAME_MAX_LENGTH),
    panNumber: requiredText(REFERENCE_MAX_LENGTH),
    isVatRegistered: z.boolean(),
    vatNumber: z.string().trim().max(REFERENCE_MAX_LENGTH, "This is too long"),
    registeredAddress: requiredText(ADDRESS_MAX_LENGTH),
    representativeName: requiredText(NAME_MAX_LENGTH),
    representativeRole: requiredText(NAME_MAX_LENGTH),
    representativePhone: nepalPhoneField("Enter a valid Nepali phone number starting with 98"),
    representativeEmail: z.email("Enter a valid email address"),
    complaintContact: requiredText(CONTACT_MAX_LENGTH),
    returnTerms: requiredText(RETURN_TERMS_MAX_LENGTH),
  })
  .refine(({ isVatRegistered, vatNumber }) => !isVatRegistered || vatNumber.length > 0, {
    path: ["vatNumber"],
    message: "Add the VAT number of a VAT-registered business",
  });

export type VerificationFormValues = z.infer<typeof verificationSchema>;

export const toVerificationFormValues = (
  details: BrandVerificationDetails | null,
): VerificationFormValues => ({
  legalName: details?.legalName ?? "",
  businessType: details?.businessType ?? "SOLE_PROPRIETORSHIP",
  registrationNumber: details?.registrationNumber ?? "",
  registrationAuthority: details?.registrationAuthority ?? "",
  panNumber: details?.panNumber ?? "",
  isVatRegistered: details?.isVatRegistered ?? false,
  vatNumber: details?.vatNumber ?? "",
  registeredAddress: details?.registeredAddress ?? "",
  representativeName: details?.representativeName ?? "",
  representativeRole: details?.representativeRole ?? "",
  representativePhone: details?.representativePhone ?? "",
  representativeEmail: details?.representativeEmail ?? "",
  complaintContact: details?.complaintContact ?? "",
  returnTerms: details?.returnTerms ?? "",
});

export const toVerificationDetails = ({
  vatNumber,
  ...values
}: VerificationFormValues): BrandVerificationDetails => ({
  ...values,
  vatNumber: values.isVatRegistered ? vatNumber : null,
});

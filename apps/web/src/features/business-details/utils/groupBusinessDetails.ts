import type { PlatformBusinessDetailField, PlatformBusinessDetails } from "@outfiqe/types";

export type BusinessDetailRow = {
  field: PlatformBusinessDetailField;
  label: string;
  value: string;
};

type DetailLabel = readonly [PlatformBusinessDetailField, string];

const COMPANY_FIELD_LABELS: readonly DetailLabel[] = [
  ["legalName", "Legal name"],
  ["registeredAddress", "Registered address"],
  ["registrationNumber", "Registration number"],
  ["registrationAuthority", "Registered with"],
  ["panOrVatNumber", "PAN or VAT number"],
  ["ecommerceListingNumber", "E-commerce listing number"],
  ["contactEmail", "Email"],
  ["contactPhone", "Phone"],
];

const GRIEVANCE_FIELD_LABELS: readonly DetailLabel[] = [
  ["grievanceOfficerName", "Name"],
  ["grievanceOfficerEmail", "Email"],
  ["grievanceOfficerPhone", "Phone"],
  ["grievanceOfficerAddress", "Address"],
];

const toFilledRows = (
  details: PlatformBusinessDetails,
  labels: readonly DetailLabel[],
): BusinessDetailRow[] =>
  labels.flatMap(([field, label]) => {
    const value = details[field];
    return value ? [{ field, label, value }] : [];
  });

export const groupBusinessDetails = (details: PlatformBusinessDetails) => ({
  companyRows: toFilledRows(details, COMPANY_FIELD_LABELS),
  grievanceRows: toFilledRows(details, GRIEVANCE_FIELD_LABELS),
});

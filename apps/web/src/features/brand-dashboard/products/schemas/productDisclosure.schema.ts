import type { ProductDisclosureFields } from "@outfiqe/types";
import { z } from "zod";

import { ApiClientError } from "@/shared/lib/apiClient";

export type DisclosureFieldName = keyof ProductDisclosureFields;

export const DISCLOSURE_FIELDS: {
  name: DisclosureFieldName;
  label: string;
  maxLength: number;
  isMultiline: boolean;
}[] = [
  { name: "description", label: "Description", maxLength: 5_000, isMultiline: true },
  { name: "material", label: "Material", maxLength: 200, isMultiline: false },
  { name: "countryOfOrigin", label: "Country of origin", maxLength: 100, isMultiline: false },
  { name: "careInstructions", label: "Care instructions", maxLength: 1_000, isMultiline: true },
  { name: "warrantyTerms", label: "Warranty terms", maxLength: 1_000, isMultiline: true },
  { name: "manufacturerName", label: "Manufacturer", maxLength: 200, isMultiline: false },
];

export const REQUIRED_DISCLOSURE_FIELDS = ["material", "countryOfOrigin"] as const;

const MISSING_PRODUCT_DETAILS_CODE = "PRODUCT_DETAILS_REQUIRED";

const optionalText = (maxLength: number) =>
  z.string().trim().max(maxLength, "This is too long").optional();

export const productDisclosureFormShape = {
  description: optionalText(5_000),
  material: optionalText(200),
  countryOfOrigin: optionalText(100),
  careInstructions: optionalText(1_000),
  warrantyTerms: optionalText(1_000),
  manufacturerName: optionalText(200),
};

type DisclosureFormValues = Partial<Record<DisclosureFieldName, string>>;
type SavedDisclosure = Partial<Record<DisclosureFieldName, string | null>>;

export const toDisclosureFormValues = (saved: SavedDisclosure): DisclosureFormValues => ({
  description: saved.description ?? "",
  material: saved.material ?? "",
  countryOfOrigin: saved.countryOfOrigin ?? "",
  careInstructions: saved.careInstructions ?? "",
  warrantyTerms: saved.warrantyTerms ?? "",
  manufacturerName: saved.manufacturerName ?? "",
});

export const omitUnchangedBlankDetails = <Payload extends DisclosureFormValues>(
  payload: Payload,
  saved: SavedDisclosure,
): Payload => {
  const trimmedPayload = { ...payload };
  DISCLOSURE_FIELDS.forEach(({ name }) => {
    if (!trimmedPayload[name] && !saved[name]) delete trimmedPayload[name];
  });
  return trimmedPayload;
};

export const omitBlankDetails = <Payload extends DisclosureFormValues>(payload: Payload): Payload =>
  omitUnchangedBlankDetails(payload, {});

export const isMissingProductDetails = (error: unknown): error is ApiClientError =>
  error instanceof ApiClientError && error.code === MISSING_PRODUCT_DETAILS_CODE;

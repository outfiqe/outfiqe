import type { ProductDisclosureFields } from "@outfiqe/types";

export const PRODUCT_NAME_MIN_LENGTH = 2;
export const PRODUCT_NAME_MAX_LENGTH = 150;
export const PRODUCT_PRICE_MIN = 1;
export const PRODUCT_PRICE_MAX = 10_000_000;
export const PRODUCT_STOCK_MAX = 100_000;
export const MAX_PRODUCT_IMAGES = 6;

export const PRODUCT_PRICE_LOCKED_MESSAGE = "Your role can't change prices.";

export type DisclosureFieldName = keyof ProductDisclosureFields;

export const DISCLOSURE_MAX_LENGTH: Record<DisclosureFieldName, number> = {
  description: 5_000,
  material: 200,
  countryOfOrigin: 100,
  careInstructions: 1_000,
  warrantyTerms: 1_000,
  manufacturerName: 200,
};

export const DISCLOSURE_FIELDS: {
  name: DisclosureFieldName;
  label: string;
  isMultiline: boolean;
}[] = [
  { name: "description", label: "Description", isMultiline: true },
  { name: "material", label: "Material", isMultiline: false },
  { name: "countryOfOrigin", label: "Country of origin", isMultiline: false },
  { name: "careInstructions", label: "Care instructions", isMultiline: true },
  { name: "warrantyTerms", label: "Warranty terms", isMultiline: true },
  { name: "manufacturerName", label: "Manufacturer", isMultiline: false },
];

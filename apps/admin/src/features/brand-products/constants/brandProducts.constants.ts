import type { ProductDisclosureFields } from "@outfiqe/types";
import type { CSSProperties } from "react";

export const PRODUCT_NAME_MIN_LENGTH = 2;
export const PRODUCT_NAME_MAX_LENGTH = 150;
export const PRODUCT_PRICE_MIN = 1;
export const PRODUCT_PRICE_MAX = 10_000_000;
export const PRODUCT_STOCK_MAX = 100_000;
export const MAX_PRODUCT_IMAGES = 6;

export const THRIFT_CONDITION_NOTES_MIN_LENGTH = 3;
export const THRIFT_CONDITION_NOTES_MAX_LENGTH = 500;

export const PRODUCT_PRICE_LOCKED_MESSAGE = "Your role can't change prices.";
export const PRODUCT_TYPE_LOCKED_MESSAGE =
  "Changing the type also sets new stock, which your role can't do.";

export const MISSING_PRODUCT_DETAILS_CODE = "PRODUCT_DETAILS_REQUIRED";
export const REQUIRED_DISCLOSURE_FIELDS = ["material", "countryOfOrigin"] as const;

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

export const MISSING_BUSINESS_DETAILS_CODE = "BUSINESS_DETAILS_REQUIRED";

export const PRODUCT_CROP_AREA_STYLE: CSSProperties = {
  width: "100%",
  height: "auto",
  aspectRatio: "1 / 1",
};

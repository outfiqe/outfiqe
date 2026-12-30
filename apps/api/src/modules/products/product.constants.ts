import { millisecondsInDay } from "date-fns/constants";
import { hoursToMilliseconds } from "date-fns/hoursToMilliseconds";

export const NEW_ARRIVAL_WINDOW_MS = 7 * millisecondsInDay;

export const INVENTORY_RECONCILIATION_INTERVAL_MS = hoursToMilliseconds(24);
export const INVENTORY_MISMATCH_REPORT_LIMIT = 100;

export const LOW_STOCK_THRESHOLD = 5;

export const STAFF_PRICE_DROP_ALERT_RATIO = 0.3;

export const TRENDING_LIMIT = 5;

export const AUTOCOMPLETE_LIMIT = 6;

export const PRODUCT_RATING_MIN = 1;
export const PRODUCT_RATING_MAX = 5;

export const PRODUCT_DESCRIPTION_MAX_LENGTH = 5_000;
export const PRODUCT_MATERIAL_MAX_LENGTH = 200;
export const PRODUCT_COUNTRY_OF_ORIGIN_MAX_LENGTH = 100;
export const PRODUCT_CARE_INSTRUCTIONS_MAX_LENGTH = 1_000;
export const PRODUCT_WARRANTY_TERMS_MAX_LENGTH = 1_000;
export const PRODUCT_MANUFACTURER_NAME_MAX_LENGTH = 200;

export const PRODUCT_ACTIVITY_SCALAR_FIELDS = [
  "name",
  "price",
  "productTypeId",
  "lowStock",
  "description",
  "material",
  "countryOfOrigin",
  "careInstructions",
  "warrantyTerms",
  "manufacturerName",
  "sizeStandardId",
  "isStretchable",
  "audience",
  "isThrift",
  "thriftConditionRating",
  "thriftConditionNotes",
] as const;

export const PRODUCT_UPDATE_ACTIVITY_FIELDS = [
  ...PRODUCT_ACTIVITY_SCALAR_FIELDS,
  "categories",
  "images",
  "sizes",
] as const;

export const SIZE_CHART_ACTIVITY_FIELDS = ["isStretchable", "sizeFitRanges"] as const;

export const DISCOUNT_ACTIVITY_FIELDS = [
  "discountType",
  "percentBasisPoints",
  "fixedAmount",
  "startsAt",
  "endsAt",
] as const;

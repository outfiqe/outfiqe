import {
  DISCOUNT_TYPE,
  type DiscountType,
} from "@/features/brand-products/api/brandProductsSchemas";

export const BASIS_POINTS_PER_PERCENT = 100;
export const MIN_DISCOUNT_PERCENT = 1;
export const MAX_DISCOUNT_PERCENT = 70;
export const MIN_DISCOUNT_AMOUNT = 1;
export const MIN_SALE_PRICE = 1;

export const DISCOUNT_NOT_FOUND_CODE = "DISCOUNT_NOT_FOUND";

export const DISCOUNT_TYPE_LABEL: Record<DiscountType, string> = {
  [DISCOUNT_TYPE.PERCENT]: "Percent off",
  [DISCOUNT_TYPE.FIXED]: "Fixed amount off",
};

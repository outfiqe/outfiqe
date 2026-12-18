import { toDayEndIso } from "@outfiqe/utils";

import {
  DISCOUNT_TYPE,
  type ProductDiscount,
} from "@/features/brand-products/api/brandProductsSchemas";
import { ISO_DATE_LENGTH } from "@/lib/dateInputs";

import type { SetDiscountRequestBody, UpdateDiscountRequestBody } from "../api/discountsSchemas";
import { BASIS_POINTS_PER_PERCENT, MIN_SALE_PRICE } from "../constants/brandDiscounts.constants";
import type { DiscountFormValues } from "../schemas/discountForm.schema";

const PERCENT_DIVISOR = 100;
const DEFAULT_PERCENT_OFF = "20";

export const toDiscountFormValues = (
  activeDiscount: ProductDiscount | null,
): DiscountFormValues => ({
  discountType: activeDiscount?.discountType ?? DISCOUNT_TYPE.PERCENT,
  percentOff: activeDiscount?.percentBasisPoints
    ? String(activeDiscount.percentBasisPoints / BASIS_POINTS_PER_PERCENT)
    : DEFAULT_PERCENT_OFF,
  amountOff: activeDiscount?.fixedAmount ? String(activeDiscount.fixedAmount) : "",
  endsOn: activeDiscount?.endsAt ? activeDiscount.endsAt.slice(0, ISO_DATE_LENGTH) : "",
});

type DiscountAmountFields = Pick<UpdateDiscountRequestBody, "percentBasisPoints" | "fixedAmount">;

const toAmountFields = (values: DiscountFormValues): DiscountAmountFields =>
  values.discountType === DISCOUNT_TYPE.PERCENT
    ? { percentBasisPoints: Math.round(Number(values.percentOff) * BASIS_POINTS_PER_PERCENT) }
    : { fixedAmount: Number(values.amountOff) };

const toEndsAtIso = (endsOn: string): string | null => (endsOn ? toDayEndIso(endsOn) : null);

export const toSetDiscountBody = (
  values: DiscountFormValues,
  startsAt: Date = new Date(),
): SetDiscountRequestBody => ({
  discountType: values.discountType,
  ...toAmountFields(values),
  startsAt: startsAt.toISOString(),
  endsAt: toEndsAtIso(values.endsOn),
});

export const toUpdateDiscountBody = (values: DiscountFormValues): UpdateDiscountRequestBody => ({
  discountType: values.discountType,
  ...toAmountFields(values),
  endsAt: toEndsAtIso(values.endsOn),
});

export const calculateSalePrice = (
  listPrice: number,
  { discountType, percentOff, amountOff }: Partial<DiscountFormValues>,
): number | null => {
  const isPercent = discountType === DISCOUNT_TYPE.PERCENT;
  const amountText = isPercent ? percentOff : amountOff;
  const amount = Number(amountText);
  if (!amountText || !Number.isFinite(amount) || amount <= 0) return null;
  const discountAmount = isPercent ? Math.round((listPrice * amount) / PERCENT_DIVISOR) : amount;
  return Math.max(listPrice - discountAmount, MIN_SALE_PRICE);
};

export const describeDiscountSize = (discount: ProductDiscount): string =>
  discount.discountType === DISCOUNT_TYPE.PERCENT
    ? `${(discount.percentBasisPoints ?? 0) / BASIS_POINTS_PER_PERCENT}% off`
    : `Rs. ${(discount.fixedAmount ?? 0).toLocaleString()} off`;

import type { DiscountType } from "@/features/brand-products/api/brandProductsSchemas";

export type SetDiscountRequestBody = {
  discountType: DiscountType;
  percentBasisPoints?: number;
  fixedAmount?: number;
  startsAt: string;
  endsAt: string | null;
};

export type UpdateDiscountRequestBody = {
  discountType: DiscountType;
  percentBasisPoints?: number;
  fixedAmount?: number;
  endsAt: string | null;
};

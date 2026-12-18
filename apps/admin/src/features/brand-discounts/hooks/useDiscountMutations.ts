import { useApiMutation } from "@outfiqe/hooks";

import type { BrandProduct } from "@/features/brand-products/api/brandProductsSchemas";
import { BRAND_PRODUCTS_QUERY_KEY } from "@/features/brand-products/hooks/useBrandProducts";
import { ApiClientError } from "@/lib/apiClient";

import { discountsApi } from "../api/discountsApi";
import { DISCOUNT_NOT_FOUND_CODE } from "../constants/brandDiscounts.constants";
import type { DiscountFormValues } from "../schemas/discountForm.schema";
import { toSetDiscountBody, toUpdateDiscountBody } from "../utils/discount.utils";

const isDiscountNotFound = (error: unknown): boolean =>
  error instanceof ApiClientError && error.code === DISCOUNT_NOT_FOUND_CODE;

const saveDiscount = async (product: BrandProduct, values: DiscountFormValues) => {
  if (!product.activeDiscount) return discountsApi.set(product.id, toSetDiscountBody(values));
  try {
    return await discountsApi.update(product.id, toUpdateDiscountBody(values));
  } catch (error) {
    if (!isDiscountNotFound(error)) throw error;
    return discountsApi.set(product.id, toSetDiscountBody(values));
  }
};

export const useSaveDiscount = (product: BrandProduct) =>
  useApiMutation({
    mutationFn: (values: DiscountFormValues) => saveDiscount(product, values),
    invalidateKeys: [BRAND_PRODUCTS_QUERY_KEY],
    successMessage: "Sale price saved",
  });

export const useRemoveDiscount = () =>
  useApiMutation({
    mutationFn: async (productId: string) => {
      try {
        await discountsApi.remove(productId);
      } catch (error) {
        if (!isDiscountNotFound(error)) throw error;
      }
    },
    invalidateKeys: [BRAND_PRODUCTS_QUERY_KEY],
    successMessage: "Sale price removed",
  });

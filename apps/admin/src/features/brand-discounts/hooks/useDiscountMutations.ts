import { BRAND_PRODUCTS_QUERY_KEY, type BrandProduct } from "@outfiqe/client";
import { useApiMutation } from "@outfiqe/hooks";

import { brandProductsApi } from "@/features/brand-products/api/brandProductsApi";
import { ApiClientError } from "@/lib/apiClient";

import { DISCOUNT_NOT_FOUND_CODE } from "../constants/brandDiscounts.constants";
import type { DiscountFormValues } from "../schemas/discountForm.schema";
import { toSetDiscountBody, toUpdateDiscountBody } from "../utils/discount.utils";

const isDiscountNotFound = (error: unknown): boolean =>
  error instanceof ApiClientError && error.code === DISCOUNT_NOT_FOUND_CODE;

const saveDiscount = async (product: BrandProduct, values: DiscountFormValues) => {
  if (!product.activeDiscount)
    return brandProductsApi.setDiscount(product.id, toSetDiscountBody(values));
  try {
    return await brandProductsApi.updateDiscount(product.id, toUpdateDiscountBody(values));
  } catch (error) {
    if (!isDiscountNotFound(error)) throw error;
    return brandProductsApi.setDiscount(product.id, toSetDiscountBody(values));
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
        await brandProductsApi.removeDiscount(productId);
      } catch (error) {
        if (!isDiscountNotFound(error)) throw error;
      }
    },
    invalidateKeys: [BRAND_PRODUCTS_QUERY_KEY],
    successMessage: "Sale price removed",
  });

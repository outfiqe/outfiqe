"use client";

import {
  BRAND_PRODUCTS_QUERY_KEY,
  type ProductDiscount,
  type SetProductDiscountInput,
  type UpdateProductDiscountInput,
} from "@outfiqe/client";
import { useApiMutation } from "@outfiqe/hooks";

import type { ApiClientError } from "@/shared/lib/apiClient";

import { brandProductsApi } from "../api/brandProductsApi";
import { isDiscountNotFoundError } from "../utils/discountErrors";

const BRAND_PRODUCTS_INVALIDATE_KEYS = [BRAND_PRODUCTS_QUERY_KEY];

export const useSetProductDiscount = () =>
  useApiMutation<
    ProductDiscount,
    ApiClientError,
    { productId: string; input: SetProductDiscountInput }
  >({
    mutationFn: ({ productId, input }) => brandProductsApi.setDiscount(productId, input),
    invalidateKeys: BRAND_PRODUCTS_INVALIDATE_KEYS,
  });

export const useUpdateProductDiscount = () =>
  useApiMutation<
    ProductDiscount,
    ApiClientError,
    { productId: string; input: UpdateProductDiscountInput }
  >({
    mutationFn: ({ productId, input }) => brandProductsApi.updateDiscount(productId, input),
    invalidateKeys: BRAND_PRODUCTS_INVALIDATE_KEYS,
  });

export const useRemoveProductDiscount = () =>
  useApiMutation<void, ApiClientError, string>({
    mutationFn: async (productId) => {
      try {
        await brandProductsApi.removeDiscount(productId);
      } catch (error) {
        if (!isDiscountNotFoundError(error)) throw error;
      }
    },
    invalidateKeys: BRAND_PRODUCTS_INVALIDATE_KEYS,
  });

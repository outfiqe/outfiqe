"use client";

import {
  BRAND_PRODUCTS_QUERY_KEY,
  type BrandProductSize,
  type StockAdjustment,
} from "@outfiqe/client";
import { useApiMutation } from "@outfiqe/hooks";

import type { ApiClientError } from "@/shared/lib/apiClient";

import { brandProductsApi } from "../api/brandProductsApi";

export const useAdjustStock = () =>
  useApiMutation<
    BrandProductSize[],
    ApiClientError,
    { productId: string; adjustments: StockAdjustment[] }
  >({
    mutationFn: ({ productId, adjustments }) =>
      brandProductsApi.adjustStock(productId, adjustments),
    invalidateKeys: [BRAND_PRODUCTS_QUERY_KEY],
  });

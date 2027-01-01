"use client";

import { BRAND_PRODUCTS_QUERY_KEY } from "@outfiqe/client";
import { useApiMutation } from "@outfiqe/hooks";

import type { ApiClientError } from "@/shared/lib/apiClient";

import { brandProductsApi } from "../api/brandProductsApi";

export const useDeleteProduct = () =>
  useApiMutation<void, ApiClientError, string>({
    mutationFn: (productId) => brandProductsApi.remove(productId),
    invalidateKeys: [BRAND_PRODUCTS_QUERY_KEY],
  });

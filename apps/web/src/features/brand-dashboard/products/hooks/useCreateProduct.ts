"use client";

import { BRAND_PRODUCTS_QUERY_KEY, type BrandProduct } from "@outfiqe/client";
import { useApiMutation } from "@outfiqe/hooks";

import type { ApiClientError } from "@/shared/lib/apiClient";

import { brandProductsApi } from "../api/brandProductsApi";
import type { CreateProductPayload } from "../schemas/productForm.schema";

export const useCreateProduct = () =>
  useApiMutation<BrandProduct, ApiClientError, CreateProductPayload>({
    mutationFn: brandProductsApi.create,
    invalidateKeys: [BRAND_PRODUCTS_QUERY_KEY],
  });

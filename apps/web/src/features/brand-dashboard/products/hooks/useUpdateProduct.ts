"use client";

import { BRAND_PRODUCTS_QUERY_KEY, type BrandProduct, type SizeChartInput } from "@outfiqe/client";
import { useApiMutation } from "@outfiqe/hooks";

import type { ApiClientError } from "@/shared/lib/apiClient";

import { brandProductsApi } from "../api/brandProductsApi";
import type { UpdateProductPayload } from "../schemas/productForm.schema";

export const useUpdateProduct = () =>
  useApiMutation<BrandProduct, ApiClientError, { productId: string; input: UpdateProductPayload }>({
    mutationFn: ({ productId, input }) => brandProductsApi.update(productId, input),
    invalidateKeys: [BRAND_PRODUCTS_QUERY_KEY],
  });

export const useUpdateSizeChart = () =>
  useApiMutation<BrandProduct, ApiClientError, { productId: string; sizeChart: SizeChartInput }>({
    mutationFn: ({ productId, sizeChart }) =>
      brandProductsApi.updateSizeChart(productId, sizeChart),
    invalidateKeys: [BRAND_PRODUCTS_QUERY_KEY],
  });

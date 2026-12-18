import { useApiMutation } from "@outfiqe/hooks";

import { brandProductsApi } from "../api/brandProductsApi";
import type {
  ProductCreateInput,
  ProductUpdateInput,
  StockAdjustment,
} from "../api/brandProductsSchemas";
import { BRAND_PRODUCTS_QUERY_KEY } from "./useBrandProducts";

export const useCreateProduct = () =>
  useApiMutation({
    mutationFn: (input: ProductCreateInput) => brandProductsApi.create(input),
    invalidateKeys: [BRAND_PRODUCTS_QUERY_KEY, ["brand-overview"]],
    successMessage: "Product added",
  });

export const useUpdateProduct = (productId: string) =>
  useApiMutation({
    mutationFn: (input: ProductUpdateInput) => brandProductsApi.update(productId, input),
    invalidateKeys: [BRAND_PRODUCTS_QUERY_KEY],
    successMessage: "Product updated",
  });

export const useAdjustStock = (productId: string) =>
  useApiMutation({
    mutationFn: (adjustments: StockAdjustment[]) =>
      brandProductsApi.adjustStock(productId, adjustments),
    invalidateKeys: [BRAND_PRODUCTS_QUERY_KEY, ["brand-overview"]],
    successMessage: "Stock updated",
  });

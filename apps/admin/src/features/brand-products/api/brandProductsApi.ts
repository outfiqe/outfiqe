import { apiClient } from "@/lib/apiClient";

import {
  type BrandProduct,
  type BrandProductPage,
  brandProductPageSchema,
  brandProductSchema,
  type BrandProductSize,
  brandProductSizeListSchema,
  type ProductUpdateInput,
  type StockAdjustment,
} from "./brandProductsSchemas";

export const brandProductsApi = {
  async list(search?: string, cursor?: string): Promise<BrandProductPage> {
    const res = await apiClient.get<BrandProductPage>("/products/mine", {
      params: { search, cursor },
    });
    return brandProductPageSchema.parse(res.data);
  },

  async update(productId: string, input: ProductUpdateInput): Promise<BrandProduct> {
    const res = await apiClient.patch<BrandProduct>(`/products/${productId}`, input);
    return brandProductSchema.parse(res.data);
  },

  async adjustStock(
    productId: string,
    adjustments: StockAdjustment[],
  ): Promise<BrandProductSize[]> {
    const res = await apiClient.patch<BrandProductSize[]>(`/products/${productId}/stock`, {
      adjustments,
    });
    return brandProductSizeListSchema.parse(res.data);
  },
};

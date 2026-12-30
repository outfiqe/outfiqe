import { apiClient } from "@/lib/apiClient";

import {
  type AssignableProductType,
  assignableProductTypeListSchema,
  type AudienceLabelInput,
  type AudienceLabelResult,
  audienceLabelResultSchema,
  type AudienceSummary,
  audienceSummarySchema,
  type BrandProduct,
  type BrandProductPage,
  brandProductPageSchema,
  brandProductSchema,
  type BrandProductSize,
  brandProductSizeListSchema,
  type ProductCategory,
  productCategoryListSchema,
  type ProductCreateInput,
  type ProductUpdateInput,
  type SizeChartInput,
  type StockAdjustment,
} from "./brandProductsSchemas";

export const brandProductsApi = {
  async list(search?: string, cursor?: string): Promise<BrandProductPage> {
    const res = await apiClient.get<BrandProductPage>("/products/mine", {
      params: { search, cursor },
    });
    return brandProductPageSchema.parse(res.data);
  },

  async listUnlabelled(cursor?: string): Promise<BrandProductPage> {
    const res = await apiClient.get<BrandProductPage>("/products/mine", {
      params: { cursor, isUnlabelled: true },
    });
    return brandProductPageSchema.parse(res.data);
  },

  async getAudienceSummary(): Promise<AudienceSummary> {
    const res = await apiClient.get<AudienceSummary>("/products/mine/audience-summary");
    return audienceSummarySchema.parse(res.data);
  },

  async labelAudience(input: AudienceLabelInput): Promise<AudienceLabelResult> {
    const res = await apiClient.patch<AudienceLabelResult>("/products/mine/audience", input);
    return audienceLabelResultSchema.parse(res.data);
  },

  async getById(productId: string): Promise<BrandProduct> {
    const res = await apiClient.get<BrandProduct>(`/products/mine/${productId}`);
    return brandProductSchema.parse(res.data);
  },

  async create(input: ProductCreateInput): Promise<BrandProduct> {
    const res = await apiClient.post<BrandProduct>("/products", input);
    return brandProductSchema.parse(res.data);
  },

  async listAssignableProductTypes(): Promise<AssignableProductType[]> {
    const res = await apiClient.get<AssignableProductType[]>("/product-types/assignable");
    return assignableProductTypeListSchema.parse(res.data);
  },

  async listCategories(): Promise<ProductCategory[]> {
    const res = await apiClient.get<ProductCategory[]>("/categories");
    return productCategoryListSchema.parse(res.data);
  },

  async update(productId: string, input: ProductUpdateInput): Promise<BrandProduct> {
    const res = await apiClient.patch<BrandProduct>(`/products/${productId}`, input);
    return brandProductSchema.parse(res.data);
  },

  async updateSizeChart(productId: string, sizeChart: SizeChartInput): Promise<BrandProduct> {
    const res = await apiClient.put<BrandProduct>(`/products/${productId}/size-chart`, sizeChart);
    return brandProductSchema.parse(res.data);
  },

  async remove(productId: string): Promise<void> {
    await apiClient.del(`/products/${productId}`);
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

import type { FitRange } from "@outfiqe/utils";
import { z } from "zod";

import { apiClient } from "@/shared/lib/apiClient";

import type { CreateProductPayload, UpdateProductPayload } from "../schemas/productForm.schema";
import {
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
  brandProductSizeSchema,
  type ProductDiscount,
  productDiscountSchema,
} from "./brandProductsSchemas";

const brandProductSizeListSchema = z.array(brandProductSizeSchema);

export type StockAdjustment = { sizeId: string; delta: number };

export type SizeChartPayload = {
  isStretchable: boolean | null;
  sizes: { sizeId: string; fitRange: FitRange | null }[];
};

export type SetProductDiscountInput = {
  discountType: "PERCENT" | "FIXED";
  percentBasisPoints?: number;
  fixedAmount?: number;
  startsAt: string;
  endsAt?: string | null;
};
export type UpdateProductDiscountInput = Partial<SetProductDiscountInput>;

export const brandProductsApi = {
  async list(cursor?: string, search?: string): Promise<BrandProductPage> {
    const res = await apiClient.get<BrandProductPage>("/products/mine", {
      params: { cursor, search },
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

  async get(productId: string): Promise<BrandProduct> {
    const res = await apiClient.get<BrandProduct>(`/products/mine/${productId}`);
    return brandProductSchema.parse(res.data);
  },

  async create(input: CreateProductPayload): Promise<BrandProduct> {
    const res = await apiClient.post<BrandProduct>("/products", input);
    return brandProductSchema.parse(res.data);
  },

  async update(productId: string, input: UpdateProductPayload): Promise<BrandProduct> {
    const res = await apiClient.patch<BrandProduct>(`/products/${productId}`, input);
    return brandProductSchema.parse(res.data);
  },

  async updateSizeChart(productId: string, sizeChart: SizeChartPayload): Promise<BrandProduct> {
    const res = await apiClient.put<BrandProduct>(`/products/${productId}/size-chart`, sizeChart);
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

  async remove(productId: string): Promise<void> {
    await apiClient.del(`/products/${productId}`);
  },

  async setDiscount(productId: string, input: SetProductDiscountInput): Promise<ProductDiscount> {
    const res = await apiClient.post<ProductDiscount>(`/products/${productId}/discount`, input);
    return productDiscountSchema.parse(res.data);
  },

  async updateDiscount(
    productId: string,
    input: UpdateProductDiscountInput,
  ): Promise<ProductDiscount> {
    const res = await apiClient.patch<ProductDiscount>(`/products/${productId}/discount`, input);
    return productDiscountSchema.parse(res.data);
  },

  async removeDiscount(productId: string): Promise<void> {
    await apiClient.del(`/products/${productId}/discount`);
  },
};

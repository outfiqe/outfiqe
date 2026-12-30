import type { ProductAudience } from "@outfiqe/utils";
import { z } from "zod";

import { apiClient } from "@/lib/apiClient";

import { productSchema, type ProductStatusValue } from "./productsSchemas";

const productPageSchema = z.object({
  products: z.array(productSchema),
  nextCursor: z.string().nullable(),
});
export type ProductPage = z.infer<typeof productPageSchema>;

export type ProductReviewFilters = {
  status: ProductStatusValue;
  isThrift?: boolean;
  isUnlabelled?: boolean;
};

export const productsApi = {
  async list(
    { status, isThrift, isUnlabelled }: ProductReviewFilters,
    cursor?: string,
  ): Promise<ProductPage> {
    const params = new URLSearchParams({ status });
    if (cursor) params.set("cursor", cursor);
    if (isThrift !== undefined) params.set("isThrift", String(isThrift));
    if (isUnlabelled) params.set("isUnlabelled", "true");

    const res = await apiClient.get<ProductPage>(`/products/review?${params.toString()}`);
    return productPageSchema.parse(res.data);
  },

  async approve(id: string): Promise<void> {
    await apiClient.post(`/products/${id}/approve`);
  },

  async reject(id: string): Promise<void> {
    await apiClient.post(`/products/${id}/reject`);
  },

  async labelAudience(id: string, audience: ProductAudience): Promise<void> {
    await apiClient.patch(`/products/${id}/audience`, { audience });
  },
};

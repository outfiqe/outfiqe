import {
  type ProductDiscount,
  productDiscountSchema,
} from "@/features/brand-products/api/brandProductsSchemas";
import { apiClient } from "@/lib/apiClient";

import type { SetDiscountRequestBody, UpdateDiscountRequestBody } from "./discountsSchemas";

const discountPath = (productId: string): string => `/products/${productId}/discount`;

export const discountsApi = {
  async set(productId: string, body: SetDiscountRequestBody): Promise<ProductDiscount> {
    const res = await apiClient.post<ProductDiscount>(discountPath(productId), body);
    return productDiscountSchema.parse(res.data);
  },

  async update(productId: string, body: UpdateDiscountRequestBody): Promise<ProductDiscount> {
    const res = await apiClient.patch<ProductDiscount>(discountPath(productId), body);
    return productDiscountSchema.parse(res.data);
  },

  async remove(productId: string): Promise<void> {
    await apiClient.del(discountPath(productId));
  },
};

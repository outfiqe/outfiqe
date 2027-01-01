import { apiClient } from "@/lib/apiClient";

import {
  type AssignableProductType,
  assignableProductTypeListSchema,
  type ProductCategory,
  productCategoryListSchema,
} from "./productFormOptionsSchemas";

export const productFormOptionsApi = {
  async listAssignableProductTypes(): Promise<AssignableProductType[]> {
    const res = await apiClient.get<AssignableProductType[]>("/product-types/assignable");
    return assignableProductTypeListSchema.parse(res.data);
  },

  async listCategories(): Promise<ProductCategory[]> {
    const res = await apiClient.get<ProductCategory[]>("/categories");
    return productCategoryListSchema.parse(res.data);
  },
};

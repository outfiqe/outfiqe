import { apiClient } from "@/lib/apiClient";

import {
  type BrandReturn,
  brandReturnSchema,
  type BrandReturnsPage,
  brandReturnsPageSchema,
} from "./brandReturnsSchemas";

const BRAND_RETURNS_PATH = "/logistics/brand/returns";

export const brandReturnsApi = {
  async list(cursor?: string): Promise<BrandReturnsPage> {
    const res = await apiClient.get<BrandReturnsPage>(BRAND_RETURNS_PATH, { params: { cursor } });
    return brandReturnsPageSchema.parse(res.data);
  },

  async confirm(brandReturnId: string): Promise<BrandReturn> {
    const res = await apiClient.post<BrandReturn>(`${BRAND_RETURNS_PATH}/${brandReturnId}/confirm`);
    return brandReturnSchema.parse(res.data);
  },
};

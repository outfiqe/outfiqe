import { apiClient } from "@/lib/apiClient";

import {
  type BrandActivityFilterOptions,
  brandActivityFilterOptionsSchema,
  type BrandActivityFilters,
  type BrandActivityPage,
  brandActivityPageSchema,
} from "./brandActivitySchemas";

export const brandActivityApi = {
  async list(filters: BrandActivityFilters, cursor?: string): Promise<BrandActivityPage> {
    const res = await apiClient.get<BrandActivityPage>("/brands/me/activity", {
      params: { ...filters, cursor },
    });
    return brandActivityPageSchema.parse(res.data);
  },

  async listFilterOptions(): Promise<BrandActivityFilterOptions> {
    const res = await apiClient.get<BrandActivityFilterOptions>("/brands/me/activity/filters");
    return brandActivityFilterOptionsSchema.parse(res.data);
  },
};

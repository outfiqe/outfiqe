import { apiClient } from "@/lib/apiClient";

import { type BrandOverview, brandOverviewSchema } from "./brandOverviewSchemas";

export const brandOverviewApi = {
  async getMine(periodDays: number): Promise<BrandOverview> {
    const res = await apiClient.get<BrandOverview>("/brands/me/overview", {
      params: { days: periodDays },
    });
    return brandOverviewSchema.parse(res.data);
  },
};

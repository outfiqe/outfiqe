import { apiClient } from "@/lib/apiClient";

import {
  type BrandEarningsSummary,
  brandEarningsSummarySchema,
  type BrandPayoutsPage,
  brandPayoutsPageSchema,
} from "./brandEarningsSchemas";

const BRAND_PAYOUTS_PATH = "/brand-payouts/me";

export const brandEarningsApi = {
  async getSummary(): Promise<BrandEarningsSummary> {
    const res = await apiClient.get<BrandEarningsSummary>(`${BRAND_PAYOUTS_PATH}/summary`);
    return brandEarningsSummarySchema.parse(res.data);
  },

  async listPayouts(cursor?: string): Promise<BrandPayoutsPage> {
    const res = await apiClient.get<BrandPayoutsPage>(BRAND_PAYOUTS_PATH, { params: { cursor } });
    return brandPayoutsPageSchema.parse(res.data);
  },
};

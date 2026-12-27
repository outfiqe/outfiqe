import { apiClient } from "@/shared/lib/apiClient";

import {
  type BrandPayoutSummary,
  brandPayoutSummarySchema,
  type BrandSalesPage,
  brandSalesPageSchema,
} from "./brandPayoutSchemas";

export const brandPayoutApi = {
  async getMySummary(): Promise<BrandPayoutSummary> {
    const res = await apiClient.get<BrandPayoutSummary>("/brand-payouts/me/summary");
    return brandPayoutSummarySchema.parse(res.data);
  },

  async listMySales(cursor?: string): Promise<BrandSalesPage> {
    const res = await apiClient.get<BrandSalesPage>("/brand-payouts/me", { params: { cursor } });
    return brandSalesPageSchema.parse(res.data);
  },
};

import { z } from "zod";

import { apiClient } from "@/lib/apiClient";

const OWN_BUSINESS_DETAILS_PATH = "/brand-compliance/me";

const businessDetailsOverviewSchema = z.object({
  verification: z.object({ status: z.string() }).nullable(),
});

export type BusinessDetailsOverview = z.infer<typeof businessDetailsOverviewSchema>;

export const businessDetailsApi = {
  async getOwnOverview(): Promise<BusinessDetailsOverview> {
    const res = await apiClient.get(OWN_BUSINESS_DETAILS_PATH);
    return businessDetailsOverviewSchema.parse(res.data);
  },
};

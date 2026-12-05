import { z } from "zod";

import { apiClient } from "@/lib/apiClient";

const readinessSchema = z.object({
  isEnforced: z.boolean(),
  isSellerAgreementPublished: z.boolean(),
  activeBrandCount: z.number(),
  activeBrandsNotMeetingRequirementsCount: z.number(),
  heldActiveBrandCount: z.number(),
});
export type SellingReadiness = z.infer<typeof readinessSchema>;

const PATH = "/platform/brand-compliance/enforcement";

export const sellingRequirementsApi = {
  async getReadiness(): Promise<SellingReadiness> {
    const res = await apiClient.get<SellingReadiness>(PATH);
    return readinessSchema.parse(res.data);
  },

  async setEnforced(enforced: boolean): Promise<SellingReadiness> {
    const res = await apiClient.put<SellingReadiness>(PATH, { enforced });
    return readinessSchema.parse(res.data);
  },
};

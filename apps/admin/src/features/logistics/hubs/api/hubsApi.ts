import { apiClient } from "@/lib/apiClient";

import type { CoverageRuleBody } from "../../delivery-coverage/api/coverageSchemas";
import {
  type Hub,
  hubListSchema,
  type HubPickupCoverageResult,
  hubPickupCoverageResultSchema,
  type HubRequestBody,
  hubSchema,
} from "./hubsSchemas";

const HUBS_PATH = "/logistics/admin/hubs";

export const hubsApi = {
  async list(): Promise<Hub[]> {
    const res = await apiClient.get(HUBS_PATH);
    return hubListSchema.parse(res.data).hubs;
  },

  async create(body: HubRequestBody): Promise<Hub> {
    const res = await apiClient.post(HUBS_PATH, body);
    return hubSchema.parse(res.data);
  },

  async update(hubId: string, body: HubRequestBody): Promise<Hub> {
    const res = await apiClient.put(`${HUBS_PATH}/${hubId}`, body);
    return hubSchema.parse(res.data);
  },

  async setPickupCoverage(
    hubId: string,
    rules: CoverageRuleBody[],
  ): Promise<HubPickupCoverageResult> {
    const res = await apiClient.put(`${HUBS_PATH}/${hubId}/pickup-coverage`, { rules });
    return hubPickupCoverageResultSchema.parse(res.data);
  },
};

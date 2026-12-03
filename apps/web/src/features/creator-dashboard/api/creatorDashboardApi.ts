import { apiClient } from "@/shared/lib/apiClient";

import {
  type CreatorProfile,
  creatorProfileSchema,
  type UpdateCreatorProfileInput,
} from "./creatorDashboardSchemas";

export const creatorDashboardApi = {
  async updateMe(input: UpdateCreatorProfileInput): Promise<CreatorProfile> {
    const res = await apiClient.patch<CreatorProfile>("/creators/me", input);
    return creatorProfileSchema.parse(res.data);
  },
};

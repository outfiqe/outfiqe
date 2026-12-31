import { apiClient } from "./apiClient";
import { myFeatureFlagsSchema } from "./featureFlagsSchema";

export type FeatureFlagKey =
  | "outfit_builder"
  | "outfit_photos"
  | "outfit_try_on"
  | "outfit_public_feed"
  | "size_fit"
  | "khalti_payments"
  | "audience_filter";

export const featureFlagsApi = {
  async listMine(): Promise<string[]> {
    const res = await apiClient.get("/feature-flags/mine");
    return myFeatureFlagsSchema.parse(res.data).enabledKeys;
  },
};

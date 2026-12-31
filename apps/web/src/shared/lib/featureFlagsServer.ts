import "server-only";

import type { FeatureFlagKey } from "./featureFlagsApi";
import { myFeatureFlagsSchema } from "./featureFlagsSchema";
import { serverApiRequest } from "./serverApiClient";

export const isFeatureOnForEveryoneServer = async (key: FeatureFlagKey): Promise<boolean> => {
  try {
    const flags = await serverApiRequest<unknown>("/feature-flags/mine");
    return myFeatureFlagsSchema.parse(flags).enabledKeys.includes(key);
  } catch {
    return false;
  }
};

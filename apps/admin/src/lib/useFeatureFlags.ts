import { useQuery } from "@tanstack/react-query";
import { z } from "zod";

import { apiClient } from "@/lib/apiClient";

export type FeatureFlagKey = "khalti_payments" | "outfit_builder";

type FeatureFlags = {
  enabledKeys: readonly string[];
  isPending: boolean;
  isError: boolean;
};

const NO_ENABLED_KEYS: readonly string[] = [];
const myFeatureFlagsSchema = z.object({ enabledKeys: z.array(z.string()) });

export const useFeatureFlags = (): FeatureFlags => {
  const {
    data: enabledKeys,
    isPending,
    isError,
  } = useQuery({
    queryKey: ["feature-flags", "mine"],
    queryFn: async () => {
      const res = await apiClient.get("/feature-flags/mine");
      return myFeatureFlagsSchema.parse(res.data).enabledKeys;
    },
  });
  return { enabledKeys: enabledKeys ?? NO_ENABLED_KEYS, isPending, isError };
};

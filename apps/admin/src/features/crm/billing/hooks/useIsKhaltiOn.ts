import { type FeatureFlagKey, useFeatureFlags } from "@/lib/useFeatureFlags";

const KHALTI_PAYMENTS_FLAG: FeatureFlagKey = "khalti_payments";

export const useIsKhaltiOn = (): boolean =>
  useFeatureFlags().enabledKeys.includes(KHALTI_PAYMENTS_FLAG);

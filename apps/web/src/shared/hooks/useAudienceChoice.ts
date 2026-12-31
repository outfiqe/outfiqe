"use client";

import { parseProductAudience } from "@outfiqe/utils";
import { useSearchParams } from "next/navigation";

import { ALL_AUDIENCES, type AudienceChoice } from "@/shared/components/AudienceFilter";
import { useFeatureFlagState } from "@/shared/hooks/useFeatureFlag";
import { usePendingSelection } from "@/shared/hooks/usePendingSelection";

export const AUDIENCE_SEARCH_PARAM = "audience";

export const useAudienceChoice = () => {
  const searchParams = useSearchParams();
  const { isEnabled, isResolved } = useFeatureFlagState("audience_filter");

  const requestedAudience = parseProductAudience(searchParams.get(AUDIENCE_SEARCH_PARAM));
  const audienceInUrl: AudienceChoice =
    (isEnabled ? requestedAudience : undefined) ?? ALL_AUDIENCES;
  const { pendingValue, markPending } = usePendingSelection<AudienceChoice>(audienceInUrl);

  return {
    isAudienceFilterEnabled: isEnabled,
    isAudienceUndecided: requestedAudience !== undefined && !isResolved,
    audience: pendingValue ?? audienceInUrl,
    isNavigatingAudience: pendingValue !== null,
    markAudiencePending: markPending,
  };
};

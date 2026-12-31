"use client";

import { parseProductAudience } from "@outfiqe/utils";
import { useSearchParams } from "next/navigation";

import { ALL_AUDIENCES, type AudienceChoice } from "@/shared/components/AudienceFilter";
import { useFeatureFlagState } from "@/shared/hooks/useFeatureFlag";
import { usePendingSelection } from "@/shared/hooks/usePendingSelection";

export const AUDIENCE_SEARCH_PARAM = "audience";

export type AudienceChoiceState = {
  isAudienceFilterEnabled: boolean;
  isAudienceUndecided: boolean;
  audience: AudienceChoice;
  isNavigatingAudience: boolean;
  markAudiencePending: (audience: AudienceChoice) => void;
};

export const useAudienceChoice = (isFilterOnFromServer = false): AudienceChoiceState => {
  const searchParams = useSearchParams();
  const { isEnabled, isResolved } = useFeatureFlagState("audience_filter");
  const isAudienceFilterEnabled = isResolved ? isEnabled : isFilterOnFromServer;

  const requestedAudience = parseProductAudience(searchParams.get(AUDIENCE_SEARCH_PARAM));
  const audienceInUrl: AudienceChoice =
    (isAudienceFilterEnabled ? requestedAudience : undefined) ?? ALL_AUDIENCES;
  const { pendingValue, markPending } = usePendingSelection<AudienceChoice>(audienceInUrl);

  return {
    isAudienceFilterEnabled,
    isAudienceUndecided: requestedAudience !== undefined && !isResolved && !isFilterOnFromServer,
    audience: pendingValue ?? audienceInUrl,
    isNavigatingAudience: pendingValue !== null,
    markAudiencePending: markPending,
  };
};

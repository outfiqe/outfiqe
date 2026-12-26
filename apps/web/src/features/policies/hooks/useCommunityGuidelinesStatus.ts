"use client";

import { useQuery } from "@tanstack/react-query";

import { useAuth } from "@/features/auth/context/AuthContext";

import { policiesApi } from "../api/policiesApi";
import { policyQueryKeys } from "../constants/policyQueryKeys";

const COMMUNITY_AUDIENCE = "COMMUNITY";

export const useCommunityGuidelinesStatus = () => {
  const { state, isAuthenticated, isShopper } = useAuth();

  return useQuery({
    queryKey: policyQueryKeys.communityAgreementStatus(state.user?.id),
    queryFn: () => policiesApi.getAgreementStatus(COMMUNITY_AUDIENCE),
    enabled: isAuthenticated && isShopper,
  });
};

"use client";

import { useQuery } from "@tanstack/react-query";

import { useAuth } from "@/features/auth/context/AuthContext";

import { policiesApi } from "../api/policiesApi";
import { policyQueryKeys } from "../constants/policyQueryKeys";

export const useAgreementStatus = () => {
  const { state, isAuthenticated, isShopper, isBrandOwner } = useAuth();

  return useQuery({
    queryKey: policyQueryKeys.agreementStatus(state.user?.id),
    queryFn: () => policiesApi.getAgreementStatus(),
    enabled: isAuthenticated && (isShopper || isBrandOwner),
  });
};

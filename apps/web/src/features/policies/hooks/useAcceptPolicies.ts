"use client";

import type { AgreementStatus } from "@outfiqe/types";
import { useMutation, useQueryClient } from "@tanstack/react-query";

import type { ApiClientError } from "@/shared/lib/apiClient";

import { type AcceptPoliciesInput, policiesApi } from "../api/policiesApi";
import { policyQueryKeys } from "../constants/policyQueryKeys";

export const useAcceptPolicies = () => {
  const queryClient = useQueryClient();

  return useMutation<AgreementStatus, ApiClientError, AcceptPoliciesInput>({
    mutationFn: policiesApi.accept,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: policyQueryKeys.all }),
  });
};

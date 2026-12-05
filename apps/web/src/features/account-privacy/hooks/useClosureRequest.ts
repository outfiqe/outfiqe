"use client";

import type { AccountClosureRequestView } from "@outfiqe/types";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { useAuth } from "@/features/auth";
import type { ApiClientError } from "@/shared/lib/apiClient";

import { accountPrivacyApi } from "../api/accountPrivacyApi";

export const useClosureRequest = () => {
  const { state, isAuthenticated } = useAuth();
  const queryClient = useQueryClient();
  const queryKey = ["account-closure-request", state.user?.id];
  const refreshRequest = () => queryClient.invalidateQueries({ queryKey });

  const closureRequest = useQuery({
    queryKey,
    queryFn: accountPrivacyApi.getClosureRequest,
    enabled: isAuthenticated,
  });
  const requestClosure = useMutation<AccountClosureRequestView, ApiClientError, string | undefined>(
    { mutationFn: accountPrivacyApi.requestClosure, onSuccess: refreshRequest },
  );
  const cancelClosure = useMutation<void, ApiClientError>({
    mutationFn: accountPrivacyApi.cancelClosureRequest,
    onSuccess: refreshRequest,
  });

  return { closureRequest, requestClosure, cancelClosure };
};

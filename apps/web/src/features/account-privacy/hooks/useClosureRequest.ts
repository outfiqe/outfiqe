"use client";

import type { AccountClosureRequestView } from "@outfiqe/types";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { useAuth } from "@/features/auth";
import type { ApiClientError } from "@/shared/lib/apiClient";

import {
  accountPrivacyApi,
  type ClosureCodeRequest,
  type ClosureSubmission,
} from "../api/accountPrivacyApi";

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
  const closureOptions = useQuery({
    queryKey: ["account-closure-options", state.user?.id],
    queryFn: accountPrivacyApi.getClosureOptions,
    enabled: isAuthenticated,
  });
  const sendClosureCode = useMutation<void, ApiClientError, ClosureCodeRequest>({
    mutationFn: accountPrivacyApi.sendClosureCode,
  });
  const requestClosure = useMutation<AccountClosureRequestView, ApiClientError, ClosureSubmission>({
    mutationFn: accountPrivacyApi.requestClosure,
    onSuccess: ({ status }) => (status === "PENDING" ? refreshRequest() : undefined),
  });
  const cancelClosure = useMutation<void, ApiClientError>({
    mutationFn: accountPrivacyApi.cancelClosureRequest,
    onSuccess: refreshRequest,
  });

  return { closureRequest, closureOptions, sendClosureCode, requestClosure, cancelClosure };
};

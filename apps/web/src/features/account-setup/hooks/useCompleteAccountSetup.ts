"use client";

import { useMutation } from "@tanstack/react-query";

import { type AccountSetupInput, authApi, type SessionResponse } from "@/features/auth/api/authApi";
import { useAuth } from "@/features/auth/context/AuthContext";
import { AuthActionType } from "@/features/auth/types";
import type { ApiClientError } from "@/shared/lib/apiClient";

export const useCompleteAccountSetup = () => {
  const { dispatch } = useAuth();

  return useMutation<SessionResponse, ApiClientError, AccountSetupInput>({
    mutationFn: authApi.completeAccountSetup,
    onSuccess: ({ accessToken, user }) => {
      dispatch({ type: AuthActionType.AUTH_SUCCESS, payload: { user, accessToken } });
    },
  });
};

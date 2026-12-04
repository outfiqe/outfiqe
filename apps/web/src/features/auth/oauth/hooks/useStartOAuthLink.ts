"use client";

import { useApiMutation } from "@outfiqe/hooks";

import type { ApiClientError } from "@/shared/lib/apiClient";

import type { OAuthProvider } from "../../types";
import { oauthApi, type StartOAuthLinkResponse } from "../api/oauthApi";

export const useStartOAuthLink = () =>
  useApiMutation<StartOAuthLinkResponse, ApiClientError, OAuthProvider>({
    mutationFn: oauthApi.startLink,
    onSuccess: ({ authorizationUrl }) => window.location.assign(authorizationUrl),
  });

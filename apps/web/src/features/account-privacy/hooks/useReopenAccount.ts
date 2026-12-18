"use client";

import { useMutation } from "@tanstack/react-query";

import type { ApiClientError } from "@/shared/lib/apiClient";

import { accountPrivacyApi } from "../api/accountPrivacyApi";

export const useReopenAccount = () =>
  useMutation<void, ApiClientError, string>({ mutationFn: accountPrivacyApi.reopenAccount });

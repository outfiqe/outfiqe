"use client";

import { useMutation } from "@tanstack/react-query";

import type { ApiClientError } from "@/shared/lib/apiClient";

import { closurePayoutDetailsApi } from "../api/closurePayoutDetailsApi";
import type { ClosurePayoutDetailsInput } from "../api/closurePayoutDetailsSchemas";

export const useSubmitClosurePayoutDetails = (token: string) =>
  useMutation<void, ApiClientError, ClosurePayoutDetailsInput>({
    mutationFn: (details) => closurePayoutDetailsApi.submitDetails(token, details),
  });

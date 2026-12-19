"use client";

import { useMutation } from "@tanstack/react-query";

import type { ApiClientError } from "@/shared/lib/apiClient";

import { museApplicationApi } from "../api/museApplicationApi";
import type { MuseApplication } from "../api/museApplicationSchemas";
import { useMuseApplicationSync } from "./useMuseApplicationSync";

export const useWithdrawMuseApplication = () => {
  const { storeWithdrawnApplication, refetchWhenStatusChanged } = useMuseApplicationSync();

  return useMutation<MuseApplication, ApiClientError, void>({
    mutationFn: museApplicationApi.withdraw,
    onSuccess: storeWithdrawnApplication,
    onError: refetchWhenStatusChanged,
  });
};

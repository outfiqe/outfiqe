"use client";

import { useMutation } from "@tanstack/react-query";

import type { ApiClientError } from "@/shared/lib/apiClient";

import { museApplicationApi } from "../api/museApplicationApi";
import type { MuseApplication, UpdateMuseApplicationBody } from "../api/museApplicationSchemas";
import { useMuseApplicationSync } from "./useMuseApplicationSync";

export const useUpdateMuseApplication = () => {
  const { storeSubmittedApplication, refetchWhenStatusChanged } = useMuseApplicationSync();

  return useMutation<MuseApplication, ApiClientError, UpdateMuseApplicationBody>({
    mutationFn: museApplicationApi.update,
    onSuccess: storeSubmittedApplication,
    onError: refetchWhenStatusChanged,
  });
};

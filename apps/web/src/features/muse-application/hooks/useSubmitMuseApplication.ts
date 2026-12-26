"use client";

import { useMutation } from "@tanstack/react-query";

import type { ApiClientError } from "@/shared/lib/apiClient";

import { museApplicationApi } from "../api/museApplicationApi";
import type { CreateMuseApplicationBody, MuseApplication } from "../api/museApplicationSchemas";
import { useMuseApplicationSync } from "./useMuseApplicationSync";

export const useSubmitMuseApplication = () => {
  const { storeSubmittedApplication, refetchWhenStatusChanged } = useMuseApplicationSync();

  return useMutation<MuseApplication, ApiClientError, CreateMuseApplicationBody>({
    mutationFn: museApplicationApi.submit,
    onSuccess: storeSubmittedApplication,
    onError: refetchWhenStatusChanged,
  });
};

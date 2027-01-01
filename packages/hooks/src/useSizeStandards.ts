"use client";

import type { SizeStandardRequestBody, SizeStandardsApi } from "@outfiqe/client";
import { useQuery } from "@tanstack/react-query";

import { useApiMutation } from "./useApiMutation";

const SIZE_STANDARDS_QUERY_KEY = ["brand-size-standards"] as const;
const REFRESHED_QUERY_KEYS = [SIZE_STANDARDS_QUERY_KEY];

export const useSavedSizeStandards = (sizeStandardsApi: SizeStandardsApi) =>
  useQuery({
    queryKey: SIZE_STANDARDS_QUERY_KEY,
    queryFn: () => sizeStandardsApi.list(),
  });

export const useSaveSizeStandard = (
  sizeStandardsApi: SizeStandardsApi,
  standardId: string | null,
) =>
  useApiMutation({
    mutationFn: (body: SizeStandardRequestBody) =>
      standardId === null
        ? sizeStandardsApi.create(body)
        : sizeStandardsApi.update(standardId, body),
    invalidateKeys: REFRESHED_QUERY_KEYS,
    successMessage: "Size standard saved",
  });

export const useArchiveSizeStandard = (sizeStandardsApi: SizeStandardsApi) =>
  useApiMutation({
    mutationFn: (standardId: string) => sizeStandardsApi.archive(standardId),
    invalidateKeys: REFRESHED_QUERY_KEYS,
    successMessage: "Size standard archived",
  });

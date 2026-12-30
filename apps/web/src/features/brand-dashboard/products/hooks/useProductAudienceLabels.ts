"use client";

import { useApiMutation, useInfiniteCursorPage } from "@outfiqe/hooks";
import { useQuery } from "@tanstack/react-query";

import { useAuth } from "@/features/auth";
import type { ApiClientError } from "@/shared/lib/apiClient";

import { brandProductsApi } from "../api/brandProductsApi";
import type { AudienceLabelInput, AudienceLabelResult } from "../api/brandProductsSchemas";
import {
  AUDIENCE_SUMMARY_QUERY_KEY,
  BRAND_PRODUCTS_QUERY_KEY,
  UNLABELLED_PRODUCTS_QUERY_KEY,
} from "../constants/brandProductQueryKeys";

const ONE_PRODUCT = 1;

export const useAudienceSummary = () => {
  const { isAuthenticated } = useAuth();

  return useQuery({
    queryKey: AUDIENCE_SUMMARY_QUERY_KEY,
    queryFn: brandProductsApi.getAudienceSummary,
    enabled: isAuthenticated,
  });
};

export const useUnlabelledProducts = () =>
  useInfiniteCursorPage(UNLABELLED_PRODUCTS_QUERY_KEY, (cursor) =>
    brandProductsApi.listUnlabelled(cursor),
  );

export const useLabelProductAudience = () =>
  useApiMutation<AudienceLabelResult, ApiClientError, AudienceLabelInput>({
    mutationFn: brandProductsApi.labelAudience,
    invalidateKeys: [BRAND_PRODUCTS_QUERY_KEY],
    successMessage: ({ updatedCount }) =>
      `${updatedCount} product${updatedCount === ONE_PRODUCT ? "" : "s"} labelled`,
  });

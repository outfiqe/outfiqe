"use client";

import {
  type AudienceLabelInput,
  BRAND_PRODUCTS_QUERY_KEY,
  type BrandProductsApi,
} from "@outfiqe/client";
import { useQuery } from "@tanstack/react-query";

import { useApiMutation } from "./useApiMutation";
import { useInfiniteCursorPage } from "./useInfiniteCursorPage";

const AUDIENCE_SUMMARY_QUERY_KEY = [...BRAND_PRODUCTS_QUERY_KEY, "audience", "summary"] as const;
const UNLABELLED_PRODUCTS_QUERY_KEY = [
  ...BRAND_PRODUCTS_QUERY_KEY,
  "audience",
  "unlabelled",
] as const;
const ONE_PRODUCT = 1;

export const useAudienceSummary = (brandProductsApi: BrandProductsApi, isEnabled: boolean) =>
  useQuery({
    queryKey: AUDIENCE_SUMMARY_QUERY_KEY,
    queryFn: () => brandProductsApi.getAudienceSummary(),
    enabled: isEnabled,
  });

export const useUnlabelledProducts = (brandProductsApi: BrandProductsApi) =>
  useInfiniteCursorPage(UNLABELLED_PRODUCTS_QUERY_KEY, (cursor) =>
    brandProductsApi.listUnlabelled(cursor),
  );

export const useLabelProductAudience = (brandProductsApi: BrandProductsApi) =>
  useApiMutation({
    mutationFn: (input: AudienceLabelInput) => brandProductsApi.labelAudience(input),
    invalidateKeys: [BRAND_PRODUCTS_QUERY_KEY],
    successMessage: ({ updatedCount }) =>
      `${updatedCount} product${updatedCount === ONE_PRODUCT ? "" : "s"} labelled`,
  });

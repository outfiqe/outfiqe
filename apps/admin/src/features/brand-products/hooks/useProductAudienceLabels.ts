import { useApiMutation, useInfiniteCursorPage } from "@outfiqe/hooks";
import { useQuery } from "@tanstack/react-query";

import type { ApiClientError } from "@/lib/apiClient";

import { brandProductsApi } from "../api/brandProductsApi";
import type { AudienceLabelInput, AudienceLabelResult } from "../api/brandProductsSchemas";
import { BRAND_PRODUCTS_QUERY_KEY } from "./useBrandProducts";

const ONE_PRODUCT = 1;

export const useAudienceSummary = () =>
  useQuery({
    queryKey: [...BRAND_PRODUCTS_QUERY_KEY, "audience", "summary"],
    queryFn: brandProductsApi.getAudienceSummary,
  });

export const useUnlabelledProducts = () =>
  useInfiniteCursorPage([...BRAND_PRODUCTS_QUERY_KEY, "audience", "unlabelled"], (cursor) =>
    brandProductsApi.listUnlabelled(cursor),
  );

export const useLabelProductAudience = () =>
  useApiMutation<AudienceLabelResult, ApiClientError, AudienceLabelInput>({
    mutationFn: brandProductsApi.labelAudience,
    invalidateKeys: [BRAND_PRODUCTS_QUERY_KEY],
    successMessage: ({ updatedCount }) =>
      `${updatedCount} product${updatedCount === ONE_PRODUCT ? "" : "s"} labelled`,
  });

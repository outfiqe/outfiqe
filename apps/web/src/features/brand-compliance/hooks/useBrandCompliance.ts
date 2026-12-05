"use client";

import type { BrandComplianceOverview, BrandVerificationDetails } from "@outfiqe/types";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { useAuth } from "@/features/auth";
import type { ApiClientError } from "@/shared/lib/apiClient";

import { brandComplianceApi } from "../api/brandComplianceApi";
import { BRAND_COMPLIANCE_QUERY_ROOT } from "../constants/brandCompliance.constants";

export const useBrandComplianceOverview = () => {
  const { state, isBrandOwner } = useAuth();

  return useQuery({
    queryKey: [BRAND_COMPLIANCE_QUERY_ROOT, state.user?.id],
    queryFn: brandComplianceApi.getOverview,
    enabled: isBrandOwner,
  });
};

const useRefreshCompliance = () => {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: [BRAND_COMPLIANCE_QUERY_ROOT] });
};

export const useSaveVerification = () => {
  const refreshCompliance = useRefreshCompliance();

  return useMutation<BrandComplianceOverview, ApiClientError, BrandVerificationDetails>({
    mutationFn: brandComplianceApi.saveVerification,
    onSuccess: refreshCompliance,
  });
};

export const useUploadVerificationDocument = () => {
  const refreshCompliance = useRefreshCompliance();

  return useMutation<
    void,
    ApiClientError,
    { kind: Parameters<typeof brandComplianceApi.uploadDocument>[0]; file: File }
  >({
    mutationFn: ({ kind, file }) => brandComplianceApi.uploadDocument(kind, file),
    onSuccess: refreshCompliance,
  });
};

export const useRemoveVerificationDocument = () => {
  const refreshCompliance = useRefreshCompliance();

  return useMutation<void, ApiClientError, string>({
    mutationFn: brandComplianceApi.removeDocument,
    onSuccess: refreshCompliance,
  });
};

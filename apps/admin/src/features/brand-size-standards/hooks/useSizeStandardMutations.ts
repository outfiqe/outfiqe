import { useApiMutation } from "@outfiqe/hooks";

import { sizeStandardsApi } from "../api/sizeStandardsApi";
import type { SizeStandardRequestBody } from "../api/sizeStandardsSchemas";
import { SIZE_STANDARDS_QUERY_KEY } from "./useSizeStandards";

export const useSaveSizeStandard = (standardId: string | null) =>
  useApiMutation({
    mutationFn: (body: SizeStandardRequestBody) =>
      standardId === null
        ? sizeStandardsApi.create(body)
        : sizeStandardsApi.update(standardId, body),
    invalidateKeys: [SIZE_STANDARDS_QUERY_KEY],
    successMessage: "Size standard saved",
  });

export const useArchiveSizeStandard = () =>
  useApiMutation({
    mutationFn: (standardId: string) => sizeStandardsApi.archive(standardId),
    invalidateKeys: [SIZE_STANDARDS_QUERY_KEY],
    successMessage: "Size standard archived",
  });

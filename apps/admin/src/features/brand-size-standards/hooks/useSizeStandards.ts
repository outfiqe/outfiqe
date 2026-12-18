import { useQuery } from "@tanstack/react-query";

import { sizeStandardsApi } from "../api/sizeStandardsApi";

export const SIZE_STANDARDS_QUERY_KEY = ["brand-size-standards"] as const;

export const useSizeStandards = () =>
  useQuery({
    queryKey: SIZE_STANDARDS_QUERY_KEY,
    queryFn: () => sizeStandardsApi.list(),
  });

import { useQuery } from "@tanstack/react-query";

import { brandWorkspaceApi } from "../api/brandWorkspaceApi";

export const BRAND_SEAT_USAGE_QUERY_KEY = ["brand-workspace-seat-usage"];

export const useBrandSeatUsage = () =>
  useQuery({
    queryKey: BRAND_SEAT_USAGE_QUERY_KEY,
    queryFn: brandWorkspaceApi.getSeatUsage,
    retry: false,
  });

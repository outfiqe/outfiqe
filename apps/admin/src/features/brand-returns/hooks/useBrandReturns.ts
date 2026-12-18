import { useInfiniteCursorPage } from "@outfiqe/hooks";

import { brandReturnsApi } from "../api/brandReturnsApi";

export const BRAND_RETURNS_QUERY_KEY = ["brand-returns"] as const;

export const useBrandReturns = () =>
  useInfiniteCursorPage(BRAND_RETURNS_QUERY_KEY, (cursor) => brandReturnsApi.list(cursor));

import { useInfiniteCursorPage } from "@outfiqe/hooks";
import { useQuery } from "@tanstack/react-query";

import { brandEarningsApi } from "../api/brandEarningsApi";

export const BRAND_EARNINGS_SUMMARY_QUERY_KEY = ["brand-earnings", "summary"] as const;
export const BRAND_PAYOUTS_QUERY_KEY = ["brand-earnings", "payouts"] as const;

export const useBrandEarningsSummary = () =>
  useQuery({
    queryKey: BRAND_EARNINGS_SUMMARY_QUERY_KEY,
    queryFn: () => brandEarningsApi.getSummary(),
  });

export const useBrandPayouts = () =>
  useInfiniteCursorPage(BRAND_PAYOUTS_QUERY_KEY, (cursor) => brandEarningsApi.listPayouts(cursor));

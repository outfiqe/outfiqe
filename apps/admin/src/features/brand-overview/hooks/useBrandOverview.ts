import { keepPreviousData, useQuery } from "@tanstack/react-query";

import { brandOverviewApi } from "../api/brandOverviewApi";

export const useBrandOverview = (periodDays: number) =>
  useQuery({
    queryKey: ["brand-overview", periodDays],
    queryFn: () => brandOverviewApi.getMine(periodDays),
    placeholderData: keepPreviousData,
  });

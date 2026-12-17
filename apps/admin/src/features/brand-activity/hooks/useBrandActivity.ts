import { useInfiniteCursorPage } from "@outfiqe/hooks";
import { useQuery } from "@tanstack/react-query";

import { brandActivityApi } from "../api/brandActivityApi";
import type { BrandActivityFilters } from "../api/brandActivitySchemas";

export const useBrandActivity = (filters: BrandActivityFilters) =>
  useInfiniteCursorPage(["brand-activity", filters], (cursor) =>
    brandActivityApi.list(filters, cursor),
  );

export const useBrandActivityFilterOptions = () =>
  useQuery({
    queryKey: ["brand-activity-filters"],
    queryFn: brandActivityApi.listFilterOptions,
  });

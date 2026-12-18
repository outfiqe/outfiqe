import { useInfiniteCursorPage } from "@outfiqe/hooks";

import { brandProductsApi } from "../api/brandProductsApi";

export const BRAND_PRODUCTS_QUERY_KEY = ["brand-products"] as const;

export const useBrandProducts = (search: string, isEnabled = true) =>
  useInfiniteCursorPage(
    [...BRAND_PRODUCTS_QUERY_KEY, search],
    (cursor) => brandProductsApi.list(search || undefined, cursor),
    isEnabled,
  );

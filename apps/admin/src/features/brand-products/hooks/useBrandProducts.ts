import { BRAND_PRODUCTS_QUERY_KEY } from "@outfiqe/client";
import { useInfiniteCursorPage } from "@outfiqe/hooks";

import { brandProductsApi } from "../api/brandProductsApi";

export const useBrandProducts = (search: string, isEnabled = true) =>
  useInfiniteCursorPage(
    [...BRAND_PRODUCTS_QUERY_KEY, search],
    (cursor) => brandProductsApi.list({ search: search || undefined, cursor }),
    isEnabled,
  );

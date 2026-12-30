import { useInfiniteCursorPage } from "@outfiqe/hooks";

import { type ProductReviewFilters, productsApi } from "../api/productsApi";

export const useInfiniteProducts = (filters: ProductReviewFilters) =>
  useInfiniteCursorPage(["products", filters], (cursor) => productsApi.list(filters, cursor));

"use client";

import { useInfiniteCursorPage } from "@outfiqe/hooks";
import type { ProductAudience, ProductSort } from "@outfiqe/utils";

import { productsApi } from "../api/productsApi";

type UseInfiniteProductsParams = {
  category?: string;
  type?: string;
  sort?: ProductSort;
  q?: string;
  minPrice?: number;
  maxPrice?: number;
  inStock?: boolean;
  thrift?: boolean;
  audience?: ProductAudience;
  enabled?: boolean;
};

export const useInfiniteProducts = ({
  category,
  type,
  sort,
  q,
  minPrice,
  maxPrice,
  inStock,
  thrift,
  audience,
  enabled = true,
}: UseInfiniteProductsParams) => {
  return useInfiniteCursorPage(
    ["products", category, type, sort, q, minPrice, maxPrice, inStock, thrift, audience],
    (cursor) =>
      productsApi.list({
        category,
        type,
        sort,
        q,
        minPrice,
        maxPrice,
        inStock,
        thrift,
        audience,
        cursor,
      }),
    enabled,
  );
};

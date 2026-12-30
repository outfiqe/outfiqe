"use client";

import { useInfiniteCursorPage } from "@outfiqe/hooks";

import { productsApi } from "../api/productsApi";
import { type ProductListFilters, productListQueryKey } from "../utils/productListQueryKey";

type UseInfiniteProductsParams = ProductListFilters & { enabled?: boolean };

export const useInfiniteProducts = ({ enabled = true, ...filters }: UseInfiniteProductsParams) =>
  useInfiniteCursorPage(
    productListQueryKey(filters),
    (cursor) => productsApi.list({ ...filters, cursor }),
    enabled,
  );

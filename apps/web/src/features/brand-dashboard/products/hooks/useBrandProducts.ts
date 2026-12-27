"use client";

import { useInfiniteCursorPage } from "@outfiqe/hooks";

import { useAuth } from "@/features/auth";

import { brandProductsApi } from "../api/brandProductsApi";
import { BRAND_PRODUCTS_QUERY_KEY } from "../constants/brandProductQueryKeys";

export const useBrandProducts = (search?: string) => {
  const { isAuthenticated } = useAuth();

  return useInfiniteCursorPage(
    search ? [...BRAND_PRODUCTS_QUERY_KEY, search] : BRAND_PRODUCTS_QUERY_KEY,
    (cursor) => brandProductsApi.list(cursor, search),
    isAuthenticated,
  );
};

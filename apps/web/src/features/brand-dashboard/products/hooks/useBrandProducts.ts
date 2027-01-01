"use client";

import { BRAND_PRODUCTS_QUERY_KEY } from "@outfiqe/client";
import { useInfiniteCursorPage } from "@outfiqe/hooks";

import { useAuth } from "@/features/auth";

import { brandProductsApi } from "../api/brandProductsApi";

export const useBrandProducts = (search?: string) => {
  const { isAuthenticated } = useAuth();

  return useInfiniteCursorPage(
    search ? [...BRAND_PRODUCTS_QUERY_KEY, search] : BRAND_PRODUCTS_QUERY_KEY,
    (cursor) => brandProductsApi.list({ search, cursor }),
    isAuthenticated,
  );
};

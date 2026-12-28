"use client";

import { useQuery } from "@tanstack/react-query";

import { useAuth } from "@/features/auth";

import { brandProductsApi } from "../api/brandProductsApi";
import { brandProductQueryKey } from "../constants/brandProductQueryKeys";

export const useBrandProduct = (productId: string) => {
  const { isAuthenticated } = useAuth();

  return useQuery({
    queryKey: brandProductQueryKey(productId),
    queryFn: () => brandProductsApi.get(productId),
    enabled: isAuthenticated,
  });
};

import { useQuery } from "@tanstack/react-query";

import { brandProductsApi } from "../api/brandProductsApi";

const PRODUCT_TYPES_QUERY_KEY = ["brand-assignable-product-types"] as const;
const CATEGORIES_QUERY_KEY = ["brand-product-categories"] as const;

export const useAssignableProductTypes = (isEnabled = true) =>
  useQuery({
    queryKey: PRODUCT_TYPES_QUERY_KEY,
    queryFn: () => brandProductsApi.listAssignableProductTypes(),
    enabled: isEnabled,
  });

export const useProductCategories = () =>
  useQuery({
    queryKey: CATEGORIES_QUERY_KEY,
    queryFn: () => brandProductsApi.listCategories(),
  });

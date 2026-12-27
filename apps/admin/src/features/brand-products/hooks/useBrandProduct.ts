import { useQuery } from "@tanstack/react-query";

import { brandProductsApi } from "../api/brandProductsApi";
import { BRAND_PRODUCTS_QUERY_KEY } from "./useBrandProducts";

export const useBrandProduct = (productId: string) =>
  useQuery({
    queryKey: [...BRAND_PRODUCTS_QUERY_KEY, "detail", productId],
    queryFn: () => brandProductsApi.getById(productId),
  });

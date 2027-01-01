import { BRAND_PRODUCTS_QUERY_KEY } from "@outfiqe/client";
import { useQuery } from "@tanstack/react-query";

import { brandProductsApi } from "../api/brandProductsApi";

export const useBrandProduct = (productId: string) =>
  useQuery({
    queryKey: [...BRAND_PRODUCTS_QUERY_KEY, "detail", productId],
    queryFn: () => brandProductsApi.get(productId),
  });

import { BRAND_PRODUCTS_QUERY_KEY } from "@outfiqe/client";

export const brandProductQueryKey = (productId: string) => [
  ...BRAND_PRODUCTS_QUERY_KEY,
  "product",
  productId,
];

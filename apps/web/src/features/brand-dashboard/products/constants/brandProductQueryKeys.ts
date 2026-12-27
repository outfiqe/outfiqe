export const BRAND_PRODUCTS_QUERY_KEY = ["brand-products"];

export const brandProductQueryKey = (productId: string) => [
  ...BRAND_PRODUCTS_QUERY_KEY,
  "product",
  productId,
];

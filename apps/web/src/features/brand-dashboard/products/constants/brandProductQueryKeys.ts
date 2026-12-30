export const BRAND_PRODUCTS_QUERY_KEY = ["brand-products"];

export const AUDIENCE_SUMMARY_QUERY_KEY = [...BRAND_PRODUCTS_QUERY_KEY, "audience", "summary"];

export const UNLABELLED_PRODUCTS_QUERY_KEY = [
  ...BRAND_PRODUCTS_QUERY_KEY,
  "audience",
  "unlabelled",
];

export const brandProductQueryKey = (productId: string) => [
  ...BRAND_PRODUCTS_QUERY_KEY,
  "product",
  productId,
];

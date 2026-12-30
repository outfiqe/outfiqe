import type { ProductAudience, ProductSort } from "@outfiqe/utils";

export type ProductListFilters = {
  category?: string;
  type?: string;
  sort?: ProductSort;
  q?: string;
  minPrice?: number;
  maxPrice?: number;
  inStock?: boolean;
  thrift?: boolean;
  audience?: ProductAudience;
};

export const productListQueryKey = ({
  category,
  type,
  sort,
  q,
  minPrice,
  maxPrice,
  inStock,
  thrift,
  audience,
}: ProductListFilters) => [
  "products",
  category,
  type,
  sort,
  q,
  minPrice,
  maxPrice,
  inStock,
  thrift,
  audience,
];

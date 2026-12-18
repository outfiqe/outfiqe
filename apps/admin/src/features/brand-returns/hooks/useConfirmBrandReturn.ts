import { useApiMutation } from "@outfiqe/hooks";

import { BRAND_PRODUCTS_QUERY_KEY } from "@/features/brand-products/hooks/useBrandProducts";

import { brandReturnsApi } from "../api/brandReturnsApi";
import { BRAND_RETURNS_QUERY_KEY } from "./useBrandReturns";

export const useConfirmBrandReturn = () =>
  useApiMutation({
    mutationFn: (brandReturnId: string) => brandReturnsApi.confirm(brandReturnId),
    invalidateKeys: [BRAND_RETURNS_QUERY_KEY, BRAND_PRODUCTS_QUERY_KEY],
    successMessage: "Thanks. Items in good condition are back in your stock.",
  });

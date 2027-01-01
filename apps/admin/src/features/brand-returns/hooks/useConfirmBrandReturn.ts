import { BRAND_PRODUCTS_QUERY_KEY } from "@outfiqe/client";
import { useApiMutation } from "@outfiqe/hooks";

import { brandReturnsApi } from "../api/brandReturnsApi";
import { BRAND_RETURNS_QUERY_KEY } from "./useBrandReturns";

export const useConfirmBrandReturn = () =>
  useApiMutation({
    mutationFn: (brandReturnId: string) => brandReturnsApi.confirm(brandReturnId),
    invalidateKeys: [BRAND_RETURNS_QUERY_KEY, BRAND_PRODUCTS_QUERY_KEY],
    successMessage: "Thanks. Items in good condition are back in your stock.",
  });

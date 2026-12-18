"use client";

import { skipToken, useQuery } from "@tanstack/react-query";

import { checkoutApi } from "../api/checkoutApi";
import type { BuyNowLine } from "../api/checkoutSchemas";

export const useDeliveryCoverage = (
  locationId: string | null,
  buyNowLine: Pick<BuyNowLine, "productId" | "qty"> | undefined,
) => {
  const isLocationChosen = locationId !== null;
  const coverageQuery = useQuery({
    queryKey: [
      "checkout-delivery-coverage",
      locationId,
      buyNowLine?.productId ?? null,
      buyNowLine?.qty ?? null,
    ],
    queryFn:
      locationId === null
        ? skipToken
        : () => checkoutApi.getDeliveryCoverage(locationId, buyNowLine),
  });
  return {
    coverage: coverageQuery.data ?? null,
    isChecking: isLocationChosen && coverageQuery.isPending,
    hasCheckFailed: coverageQuery.isError,
  };
};

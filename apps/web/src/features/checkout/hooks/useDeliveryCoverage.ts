"use client";

import { useDebouncedValue } from "@outfiqe/hooks";
import { useQuery } from "@tanstack/react-query";

import { checkoutApi } from "../api/checkoutApi";
import { DELIVERY_COVERAGE_CITY_DEBOUNCE_MS } from "../constants/checkout.constants";

export const useDeliveryCoverage = (city: string, buyNowProductId: string | undefined) => {
  const typedCity = city.trim();
  const debouncedCity = useDebouncedValue(typedCity, DELIVERY_COVERAGE_CITY_DEBOUNCE_MS);
  const isCityChosen = debouncedCity.length > 0;
  const coverageQuery = useQuery({
    queryKey: ["checkout-delivery-coverage", debouncedCity, buyNowProductId ?? null],
    queryFn: () => checkoutApi.getDeliveryCoverage(debouncedCity, buyNowProductId),
    enabled: isCityChosen,
  });
  return {
    coverage: coverageQuery.data ?? null,
    isChecking: typedCity !== debouncedCity || (isCityChosen && coverageQuery.isPending),
    hasCheckFailed: coverageQuery.isError,
  };
};

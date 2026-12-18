"use client";

import { skipToken, useQuery } from "@tanstack/react-query";

import { deliveryZoneApi } from "../api/deliveryZoneApi";

export const useDeliveryQuote = (locationId: string | null, subtotal: number) =>
  useQuery({
    queryKey: ["delivery-quote", locationId, subtotal],
    queryFn: locationId === null ? skipToken : () => deliveryZoneApi.quote(locationId, subtotal),
  });

"use client";

import { useQuery } from "@tanstack/react-query";

import { closurePayoutDetailsApi } from "../api/closurePayoutDetailsApi";

export const useClosurePayoutLink = (token: string | null) =>
  useQuery({
    queryKey: ["closure-payout-link", token],
    queryFn: () => closurePayoutDetailsApi.verifyLink(token ?? ""),
    enabled: token !== null,
    retry: false,
    staleTime: Infinity,
  });

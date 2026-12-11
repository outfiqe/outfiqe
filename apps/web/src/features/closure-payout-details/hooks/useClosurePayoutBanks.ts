"use client";

import { useQuery } from "@tanstack/react-query";

import { closurePayoutDetailsApi } from "../api/closurePayoutDetailsApi";

export const useClosurePayoutBanks = () =>
  useQuery({
    queryKey: ["closure-payout-banks"],
    queryFn: closurePayoutDetailsApi.listBanks,
  });

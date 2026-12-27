"use client";

import { useInfiniteCursorPage } from "@outfiqe/hooks";

import { useAuth } from "@/features/auth";

import { brandPayoutApi } from "../api/brandPayoutApi";

export const useBrandSales = () => {
  const { isAuthenticated } = useAuth();

  return useInfiniteCursorPage(
    ["brand-payouts", "mine", "sales"],
    (cursor) => brandPayoutApi.listMySales(cursor),
    isAuthenticated,
  );
};

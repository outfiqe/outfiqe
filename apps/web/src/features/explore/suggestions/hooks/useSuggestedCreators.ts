"use client";

import { useQuery } from "@tanstack/react-query";

import { useAuth } from "@/features/auth/context/AuthContext";

import { exploreFeedApi } from "../../feed/api/exploreFeedApi";

export const useSuggestedCreators = () => {
  const { isAuthenticated, isAuthResolved, isWorkAccount } = useAuth();

  return useQuery({
    queryKey: ["suggested-creators"],
    queryFn: () => exploreFeedApi.suggestedCreators(),
    enabled: isAuthResolved && isAuthenticated && !isWorkAccount,
  });
};

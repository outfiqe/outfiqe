"use client";

import { useInfiniteQuery } from "@tanstack/react-query";

import { useAuth } from "@/features/auth";
import { policiesApi } from "@/features/policies/api/policiesApi";
import { policyQueryKeys } from "@/features/policies/constants/policyQueryKeys";

export const useOwnAcceptances = () => {
  const { state, isAuthenticated } = useAuth();

  return useInfiniteQuery({
    queryKey: policyQueryKeys.ownAcceptances(state.user?.id),
    queryFn: ({ pageParam }) => policiesApi.listOwnAcceptances(pageParam || undefined),
    initialPageParam: "",
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
    enabled: isAuthenticated,
  });
};

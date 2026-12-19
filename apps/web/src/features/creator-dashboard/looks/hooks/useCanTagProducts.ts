"use client";

import { useAuth } from "@/features/auth/context/AuthContext";
import { CreatorStatus } from "@/features/auth/types";

export const useCanTagProducts = (): boolean => {
  const { state } = useAuth();
  return state.user?.creatorStatus === CreatorStatus.APPROVED;
};

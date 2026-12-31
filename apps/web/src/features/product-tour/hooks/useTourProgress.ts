"use client";

import { useSavedTourProgress } from "@outfiqe/hooks";

import { useAuth } from "@/features/auth";

import { toursApi } from "../api/toursApi";

export const useTourProgress = () => {
  const { isAuthenticated } = useAuth();

  return useSavedTourProgress(toursApi, isAuthenticated);
};

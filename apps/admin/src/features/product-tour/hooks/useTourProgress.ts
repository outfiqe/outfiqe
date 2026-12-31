import { useSavedTourProgress } from "@outfiqe/hooks";

import { useAuth } from "@/features/auth/components/AuthContext";

import { toursApi } from "../api/toursApi";

export const useTourProgress = () => {
  const { state } = useAuth();

  return useSavedTourProgress(toursApi, state.status === "signed-in");
};

"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";

import { useAuth } from "@/features/auth/context/AuthContext";
import { CreatorStatus } from "@/features/auth/types";

import type { MuseApplication, MyMuseApplicationState } from "../api/museApplicationSchemas";
import {
  MUSE_APPLICATION_QUERY_KEY,
  MUSE_APPLICATION_QUERY_SCOPE,
  MUSE_APPLY_BLOCK_REASON,
} from "../constants/museApplication.constants";
import { doesErrorMeanStatusChanged } from "../utils/museApplicationErrors";

export const useMuseApplicationSync = () => {
  const queryClient = useQueryClient();
  const router = useRouter();
  const { updateUser } = useAuth();

  const refetchApplicationState = () =>
    queryClient.invalidateQueries({ queryKey: MUSE_APPLICATION_QUERY_SCOPE });

  const storeSubmittedApplication = (application: MuseApplication) => {
    queryClient.setQueryData<MyMuseApplicationState>(MUSE_APPLICATION_QUERY_KEY, {
      application,
      canApply: false,
      cannotApplyReason: MUSE_APPLY_BLOCK_REASON.ACTIVE_APPLICATION,
    });
    updateUser({ creatorStatus: CreatorStatus.PENDING });
    router.refresh();
  };

  const storeWithdrawnApplication = () => {
    updateUser({ creatorStatus: CreatorStatus.NONE });
    router.refresh();
    return refetchApplicationState();
  };

  const refetchWhenStatusChanged = (error: unknown) => {
    if (doesErrorMeanStatusChanged(error)) void refetchApplicationState();
  };

  return { storeSubmittedApplication, storeWithdrawnApplication, refetchWhenStatusChanged };
};

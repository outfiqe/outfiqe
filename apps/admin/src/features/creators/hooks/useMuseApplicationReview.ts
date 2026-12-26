import { toast } from "@outfiqe/design-system";
import { useApiMutation } from "@outfiqe/hooks";
import { useQueryClient } from "@tanstack/react-query";

import { ApiClientError } from "@/lib/apiClient";
import { getErrorMessage } from "@/lib/errorMessages";

import {
  creatorsApi,
  MUSE_APPLICATION_QUERY_KEY,
  MUSE_APPLICATIONS_QUERY_KEY,
} from "../api/creatorsApi";
import type { MuseApplicationDetail, MuseApplicationNote } from "../api/creatorsSchemas";
import {
  MUSE_API_ERROR_CODE,
  MUSE_CONFLICT_MESSAGE,
  MUSE_REVIEW_ACTION,
  MUSE_REVIEW_ACTION_SUCCESS_MESSAGE,
  type MuseReviewAction,
} from "../constants/museApplication.constants";

export type MuseReviewRequest = { action: MuseReviewAction; text?: string };

const CONFLICT_ERROR_CODES: readonly string[] = [
  MUSE_API_ERROR_CODE.APPLICATION_ALREADY_DECIDED,
  MUSE_API_ERROR_CODE.INVALID_STATUS_TRANSITION,
];

export const isReviewConflict = (error: unknown): boolean =>
  error instanceof ApiClientError && CONFLICT_ERROR_CODES.includes(error.code);

const runReviewRequest = (
  applicationId: string,
  { action, text = "" }: MuseReviewRequest,
): Promise<MuseApplicationDetail> => {
  switch (action) {
    case MUSE_REVIEW_ACTION.START_REVIEW:
      return creatorsApi.startReview(applicationId);
    case MUSE_REVIEW_ACTION.APPROVE:
      return creatorsApi.approve(applicationId);
    case MUSE_REVIEW_ACTION.REOPEN:
      return creatorsApi.reopen(applicationId);
    case MUSE_REVIEW_ACTION.REJECT:
      return creatorsApi.reject(applicationId, text);
    case MUSE_REVIEW_ACTION.REQUEST_INFO:
      return creatorsApi.requestInfo(applicationId, text);
  }
};

export const useMuseApplicationReview = (applicationId: string) => {
  const queryClient = useQueryClient();
  const detailQueryKey = [MUSE_APPLICATION_QUERY_KEY, applicationId];

  return useApiMutation({
    mutationFn: (request: MuseReviewRequest) => runReviewRequest(applicationId, request),
    successMessage: (_detail, { action }) => MUSE_REVIEW_ACTION_SUCCESS_MESSAGE[action],
    invalidateKeys: [[MUSE_APPLICATIONS_QUERY_KEY]],
    onSuccess: (detail) => {
      queryClient.setQueryData(detailQueryKey, detail);
    },
    onError: async (error) => {
      if (isReviewConflict(error)) {
        toast.error(MUSE_CONFLICT_MESSAGE);
        await queryClient.invalidateQueries({ queryKey: detailQueryKey });
        return;
      }
      toast.error(getErrorMessage(error));
    },
  });
};

export const useAddMuseApplicationNote = (applicationId: string) => {
  const queryClient = useQueryClient();
  const detailQueryKey = [MUSE_APPLICATION_QUERY_KEY, applicationId];

  return useApiMutation({
    mutationFn: (body: string) => creatorsApi.addNote(applicationId, body),
    successMessage: "Note added.",
    onSuccess: (note: MuseApplicationNote) => {
      queryClient.setQueryData<MuseApplicationDetail>(detailQueryKey, (cachedDetail) =>
        cachedDetail ? { ...cachedDetail, notes: [note, ...cachedDetail.notes] } : cachedDetail,
      );
    },
    onError: (error) => toast.error(getErrorMessage(error)),
  });
};

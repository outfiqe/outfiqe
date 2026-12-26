import { toast } from "@outfiqe/design-system";
import { useApiMutation } from "@outfiqe/hooks";

import { ApiClientError } from "@/lib/apiClient";
import { getErrorMessage } from "@/lib/errorMessages";

import {
  type CreateMuseInviteRequest,
  MUSE_INVITES_QUERY_KEY,
  museInvitesApi,
} from "../api/museInvitesApi";
import { MUSE_INVITE_ERROR_MESSAGE } from "../constants/museInvite.constants";

export const toInviteErrorMessage = (error: unknown): string =>
  (error instanceof ApiClientError ? MUSE_INVITE_ERROR_MESSAGE[error.code] : undefined) ??
  getErrorMessage(error);

export const useCreateMuseInvite = () =>
  useApiMutation({
    mutationFn: (request: CreateMuseInviteRequest) => museInvitesApi.create(request),
    successMessage: ({ invitee }) => `Invitation sent to @${invitee.handle}.`,
    invalidateKeys: [[MUSE_INVITES_QUERY_KEY]],
  });

export const useRevokeMuseInvite = () =>
  useApiMutation({
    mutationFn: (inviteId: string) => museInvitesApi.revoke(inviteId),
    successMessage: "Invitation revoked.",
    invalidateKeys: [[MUSE_INVITES_QUERY_KEY]],
    onError: (error) => toast.error(toInviteErrorMessage(error)),
  });

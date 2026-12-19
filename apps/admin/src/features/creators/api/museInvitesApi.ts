import { useInfiniteCursorPage } from "@outfiqe/hooks";

import { apiClient } from "@/lib/apiClient";

import {
  type MuseInvite,
  type MuseInvitePage,
  museInvitePageSchema,
  museInviteSchema,
  type MuseInviteStatusValue,
} from "./museInvitesSchemas";

export const MUSE_INVITES_QUERY_KEY = "admin-muse-invites";

export type CreateMuseInviteRequest = { handle: string; note?: string };

export const museInvitesApi = {
  async list(status: MuseInviteStatusValue, cursor?: string): Promise<MuseInvitePage> {
    const res = await apiClient.get<MuseInvitePage>("/muse-applications/invites", {
      params: { status, cursor },
    });
    return museInvitePageSchema.parse(res.data);
  },

  async create(request: CreateMuseInviteRequest): Promise<MuseInvite> {
    const res = await apiClient.post<MuseInvite>("/muse-applications/invites", request);
    return museInviteSchema.parse(res.data);
  },

  async revoke(inviteId: string): Promise<MuseInvite> {
    const res = await apiClient.del<MuseInvite>(`/muse-applications/invites/${inviteId}`);
    return museInviteSchema.parse(res.data);
  },
};

export const useInfiniteMuseInvites = (status: MuseInviteStatusValue) =>
  useInfiniteCursorPage([MUSE_INVITES_QUERY_KEY, status], (cursor) =>
    museInvitesApi.list(status, cursor),
  );

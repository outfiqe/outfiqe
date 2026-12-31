import { useInfiniteCursorPage } from "@outfiqe/hooks";
import { useQuery } from "@tanstack/react-query";

import { apiClient } from "@/lib/apiClient";

import {
  type MuseInvite,
  type MuseInvitePage,
  museInvitePageSchema,
  museInviteSchema,
  type MuseInviteStatusCounts,
  museInviteStatusCountsSchema,
  type MuseInviteStatusValue,
} from "./museInvitesSchemas";

export const MUSE_INVITES_QUERY_KEY = "admin-muse-invites";

export type CreateMuseInviteRequest = { handle: string; note?: string };

export const museInvitesApi = {
  async list(
    status: MuseInviteStatusValue,
    searchTerm: string,
    cursor?: string,
  ): Promise<MuseInvitePage> {
    const res = await apiClient.get<MuseInvitePage>("/muse-applications/invites", {
      params: { status, q: searchTerm || undefined, cursor },
    });
    return museInvitePageSchema.parse(res.data);
  },

  async countByStatus(searchTerm: string): Promise<MuseInviteStatusCounts> {
    const res = await apiClient.get<MuseInviteStatusCounts>("/muse-applications/invites/counts", {
      params: { q: searchTerm || undefined },
    });
    return museInviteStatusCountsSchema.parse(res.data);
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

export const useInfiniteMuseInvites = (status: MuseInviteStatusValue, searchTerm: string) =>
  useInfiniteCursorPage([MUSE_INVITES_QUERY_KEY, status, searchTerm], (cursor) =>
    museInvitesApi.list(status, searchTerm, cursor),
  );

export const useMuseInviteCounts = (searchTerm: string) =>
  useQuery({
    queryKey: [MUSE_INVITES_QUERY_KEY, "counts", searchTerm],
    queryFn: () => museInvitesApi.countByStatus(searchTerm),
  });

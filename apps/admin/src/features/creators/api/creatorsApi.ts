import { useInfiniteCursorPage } from "@outfiqe/hooks";

import { apiClient } from "@/lib/apiClient";

import {
  type MuseApplicationDetail,
  museApplicationDetailSchema,
  type MuseApplicationNote,
  museApplicationNoteSchema,
  type MuseApplicationPage,
  museApplicationPageSchema,
  type MuseApplicationStatusValue,
} from "./creatorsSchemas";

export const MUSE_APPLICATIONS_QUERY_KEY = "admin-muse-applications";
export const MUSE_APPLICATION_QUERY_KEY = "admin-muse-application";

export type MuseApplicationFilter = {
  status?: MuseApplicationStatusValue;
  search?: string;
};

const applicationPath = (applicationId: string): string => `/muse-applications/${applicationId}`;

const parseDetail = (responseData: unknown): MuseApplicationDetail =>
  museApplicationDetailSchema.parse(responseData);

export const creatorsApi = {
  async list(filter: MuseApplicationFilter, cursor?: string): Promise<MuseApplicationPage> {
    const { status, search } = filter;
    const res = await apiClient.get<MuseApplicationPage>("/muse-applications", {
      params: { status, q: search, cursor },
    });
    return museApplicationPageSchema.parse(res.data);
  },

  async get(applicationId: string): Promise<MuseApplicationDetail> {
    const res = await apiClient.get<MuseApplicationDetail>(applicationPath(applicationId));
    return parseDetail(res.data);
  },

  async startReview(applicationId: string): Promise<MuseApplicationDetail> {
    const res = await apiClient.post<MuseApplicationDetail>(
      `${applicationPath(applicationId)}/start-review`,
    );
    return parseDetail(res.data);
  },

  async approve(applicationId: string): Promise<MuseApplicationDetail> {
    const res = await apiClient.post<MuseApplicationDetail>(
      `${applicationPath(applicationId)}/approve`,
    );
    return parseDetail(res.data);
  },

  async reopen(applicationId: string): Promise<MuseApplicationDetail> {
    const res = await apiClient.post<MuseApplicationDetail>(
      `${applicationPath(applicationId)}/reopen`,
    );
    return parseDetail(res.data);
  },

  async reject(applicationId: string, reason: string): Promise<MuseApplicationDetail> {
    const res = await apiClient.post<MuseApplicationDetail>(
      `${applicationPath(applicationId)}/reject`,
      { reason },
    );
    return parseDetail(res.data);
  },

  async requestInfo(applicationId: string, message: string): Promise<MuseApplicationDetail> {
    const res = await apiClient.post<MuseApplicationDetail>(
      `${applicationPath(applicationId)}/request-info`,
      { message },
    );
    return parseDetail(res.data);
  },

  async addNote(applicationId: string, body: string): Promise<MuseApplicationNote> {
    const res = await apiClient.post<MuseApplicationNote>(
      `${applicationPath(applicationId)}/notes`,
      { body },
    );
    return museApplicationNoteSchema.parse(res.data);
  },
};

export const useInfiniteMuseApplications = (filter: MuseApplicationFilter) =>
  useInfiniteCursorPage(
    [MUSE_APPLICATIONS_QUERY_KEY, filter.status ?? "", filter.search ?? ""],
    (cursor) => creatorsApi.list(filter, cursor),
  );

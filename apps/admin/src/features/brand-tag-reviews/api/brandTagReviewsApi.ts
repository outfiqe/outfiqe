import { apiClient } from "@/lib/apiClient";

import {
  type BrandTagReviewsPage,
  brandTagReviewsPageSchema,
  type RejectTagInput,
  type TagAuthorKind,
  type TagReviewPendingCount,
  tagReviewPendingCountSchema,
  type TagReviewStatus,
} from "./brandTagReviewsSchemas";

const TAG_REVIEWS_PATH = "/tag-reviews";
const QUEUE_PAGE_SIZE = 20;

export const brandTagReviewsApi = {
  async list(
    status: TagReviewStatus,
    taggedAs?: TagAuthorKind,
    cursor?: string,
  ): Promise<BrandTagReviewsPage> {
    const res = await apiClient.get<BrandTagReviewsPage>(TAG_REVIEWS_PATH, {
      params: { status, taggedAs, limit: QUEUE_PAGE_SIZE, cursor },
    });
    return brandTagReviewsPageSchema.parse(res.data);
  },

  async pendingCount(): Promise<TagReviewPendingCount> {
    const res = await apiClient.get<TagReviewPendingCount>(`${TAG_REVIEWS_PATH}/pending-count`);
    return tagReviewPendingCountSchema.parse(res.data);
  },

  async approve(tagId: string, trustCreator: boolean): Promise<void> {
    await apiClient.post(`${TAG_REVIEWS_PATH}/${tagId}/approve`, { trustCreator });
  },

  async reject(tagId: string, input: RejectTagInput): Promise<void> {
    await apiClient.post(`${TAG_REVIEWS_PATH}/${tagId}/reject`, input);
  },
};

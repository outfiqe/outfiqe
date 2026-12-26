import type { ContentReportReason, ContentReportTarget, TagReportReason } from "@outfiqe/types";
import { LOOK_CATEGORY_VALUES, POST_LAYOUT_VALUES } from "@outfiqe/utils";
import { z } from "zod";

import { responsiveImageSchema } from "@/shared/lib/responsiveImage";

const contentReportTargetValues = [
  "CREATOR_LOOK",
  "CREATOR_LOOK_COMMENT",
  "OUTFIT_BUILD",
  "OUTFIT_BUILD_COMMENT",
  "OUTFIT_PHOTO",
  "PRODUCT",
] satisfies ContentReportTarget[];
const contentReportReasonValues = [
  "SPAM",
  "HARASSMENT_OR_BULLYING",
  "HATE_SPEECH",
  "NUDITY_OR_SEXUAL_CONTENT",
  "VIOLENCE_OR_DANGEROUS_ACTS",
  "SCAM_OR_MISLEADING",
  "INTELLECTUAL_PROPERTY",
  "COUNTERFEIT",
  "NOT_FASHION",
  "OTHER",
] satisfies ContentReportReason[];

export const contentReportTargetSchema = z.enum(contentReportTargetValues);
export const contentReportReasonSchema = z.enum(contentReportReasonValues);
export type ContentReportReasonValue = z.infer<typeof contentReportReasonSchema>;

export const submitContentReportSchema = z.object({
  targetType: contentReportTargetSchema,
  targetId: z.string(),
  reason: contentReportReasonSchema,
  note: z.string().trim().min(1).max(500).optional(),
});
export type SubmitContentReportInput = z.infer<typeof submitContentReportSchema>;

const tagReportReasonValues = [
  "COUNTERFEIT",
  "NOT_GENUINELY_WORN",
  "MISLEADING",
  "OFFENSIVE",
  "OTHER",
] satisfies TagReportReason[];

export const tagReportReasonSchema = z.enum(tagReportReasonValues);
export type TagReportReasonValue = z.infer<typeof tagReportReasonSchema>;

export const submitTagReportSchema = z.object({
  lookId: z.string(),
  productId: z.string(),
  reason: tagReportReasonSchema,
  note: z.string().trim().min(1).max(500).optional(),
});
export type SubmitTagReportInput = z.infer<typeof submitTagReportSchema>;

export const feedTaggedProductSchema = z.object({
  id: z.string(),
  name: z.string(),
  brand: z.string(),
  price: z.number(),
  imageUrl: z.string().nullable(),
  sizeWorn: z.string().nullable(),
});
export type FeedTaggedProduct = z.infer<typeof feedTaggedProductSchema>;

export const feedCreatorSchema = z.object({
  id: z.string(),
  name: z.string(),
  handle: z.string(),
  isApproved: z.boolean(),
  heightCm: z.number().nullable(),
});
export type FeedCreator = z.infer<typeof feedCreatorSchema>;

export const discoveryStatusSchema = z.enum([
  "ELIGIBLE",
  "HELD_NEW_ACCOUNT",
  "HELD_REVIEW",
  "SUPPRESSED",
]);
export type DiscoveryStatus = z.infer<typeof discoveryStatusSchema>;

export const feedPostSchema = z.object({
  id: z.string(),
  creator: feedCreatorSchema,
  imageUrl: z.string(),
  images: z.array(z.string()),
  image: responsiveImageSchema.nullish(),
  photos: z.array(responsiveImageSchema).default([]),
  layout: z.enum(POST_LAYOUT_VALUES),
  category: z.enum(LOOK_CATEGORY_VALUES),
  discoveryStatus: discoveryStatusSchema.nullish(),
  caption: z.string().nullable(),
  likeCount: z.number(),
  commentCount: z.number(),
  saveCount: z.number(),
  isLiked: z.boolean(),
  isSaved: z.boolean(),
  isFollowingCreator: z.boolean(),
  taggedProducts: z.array(feedTaggedProductSchema),
  hashtags: z.array(z.string()),
  createdAt: z.string(),
  isTrending: z.boolean(),
});
export type FeedPost = z.infer<typeof feedPostSchema>;

export const feedPageSchema = z.object({
  posts: z.array(feedPostSchema),
  nextCursor: z.string().nullable(),
});
export type FeedPage = z.infer<typeof feedPageSchema>;

export const trendingTagSchema = z.object({
  tag: z.string(),
  postCount: z.number(),
});
export type TrendingTag = z.infer<typeof trendingTagSchema>;

export const trendingTagsResponseSchema = z.object({ tags: z.array(trendingTagSchema) });

export const suggestedCreatorSchema = z.object({
  id: z.string(),
  name: z.string(),
  handle: z.string(),
  isCreator: z.boolean(),
  creatorStatus: z.string(),
  followerCount: z.number(),
});
export type SuggestedCreator = z.infer<typeof suggestedCreatorSchema>;

export const suggestedCreatorsResponseSchema = z.object({
  creators: z.array(suggestedCreatorSchema),
  nextCursor: z.string().nullable(),
});
export type SuggestedCreatorsPage = z.infer<typeof suggestedCreatorsResponseSchema>;

export const commentReplySchema = z.object({
  id: z.string(),
  parentCommentId: z.string(),
  userId: z.string(),
  userName: z.string(),
  userHandle: z.string(),
  userAvatarUrl: z.string().nullable(),
  body: z.string(),
  createdAt: z.string(),
});
export type FeedCommentReply = z.infer<typeof commentReplySchema>;

export const commentSchema = z.object({
  id: z.string(),
  userId: z.string().nullable(),
  userName: z.string(),
  userHandle: z.string().nullable(),
  userAvatarUrl: z.string().nullable(),
  body: z.string(),
  createdAt: z.string(),
  replyCount: z.number(),
  previewReplies: z.array(commentReplySchema),
});
export type FeedComment = z.infer<typeof commentSchema>;

export const commentPageSchema = z.object({
  comments: z.array(commentSchema),
  nextCursor: z.string().nullable(),
});
export type CommentPage = z.infer<typeof commentPageSchema>;

export const commentReplyPageSchema = z.object({
  replies: z.array(commentReplySchema),
  nextCursor: z.string().nullable(),
});
export type CommentReplyPage = z.infer<typeof commentReplyPageSchema>;

export const likeResultSchema = z.object({ liked: z.boolean(), likeCount: z.number() });
export const saveResultSchema = z.object({ saved: z.boolean(), saveCount: z.number() });
export const followResultSchema = z.object({ following: z.boolean(), followerCount: z.number() });

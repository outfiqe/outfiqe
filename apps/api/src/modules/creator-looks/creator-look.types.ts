import type { ResponsiveImage } from "@outfiqe/types";

import type {
  BrandMemberTagAccess,
  BrandTagReviewPolicy,
  LookCategory,
  LookDiscoveryStatus,
  PostLayout,
  TagApprovalSource,
  TagAuthorKind,
  TagRejectionReason,
  TagReviewStatus,
} from "#generated/prisma/enums.js";

export type TaggedProduct = {
  id: string;
  name: string;
  imageUrl: string | null;
};

export type CreatorLookRecord = {
  id: string;
  creatorId: string;
  imageUrl: string;
  layout: PostLayout;
  category: LookCategory;
  discoveryStatus: LookDiscoveryStatus;
  caption: string | null;
  createdAt: Date;
};

export type CreatorLookSummary = CreatorLookRecord & {
  taggedProducts: TaggedProduct[];
};

export type TaggedProductInput = {
  productId: string;
  sizeWorn: string;
};

export type ResolvedTagReview = {
  reviewStatus: TagReviewStatus;
  approvalSource: TagApprovalSource | null;
  taggedAs: TagAuthorKind;
};

export type TaggedProductCreateInput = TaggedProductInput & ResolvedTagReview;

export type LookOutfitSource = { outfitId: string; outfitVersion: number };

export type CreateCreatorLookInput = {
  creatorId: string;
  outfitSource?: LookOutfitSource;
  imageUrls: [string, ...string[]];
  imageAssetIds?: (string | null)[];
  caption?: string;
  layout?: PostLayout;
  category: LookCategory;
  discoveryStatus: LookDiscoveryStatus;
  discoveryHeldAt: Date | null;
  duplicateOfLookId: string | null;
  taggedProducts: TaggedProductCreateInput[];
  hashtags: string[];
};

export type LookAuthorStanding = {
  accountCreatedAt: Date;
  postingRestrictedUntil: Date | null;
  isApprovedMuse: boolean;
};

export type FindDuplicateLookInput = {
  creatorId: string;
  imageAssetIds: string[];
  since: Date;
};

export type UpdateCreatorLookInput = {
  imageUrls: [string, ...string[]];
  imageAssetIds?: (string | null)[];
  caption?: string;
  category?: LookCategory;
  taggedProducts: TaggedProductInput[];
  newTagStatuses: Map<string, ResolvedTagReview>;
  duplicateOfLookId: string | null;
  hashtags: string[];
};

export type CreatorLookUpdateOutcome = {
  summary: CreatorLookSummary;
  newlyApprovedProductIds: string[];
  submittedProductIds: string[];
  removedProductIds: string[];
};

export type BrandTagPolicy = {
  id: string;
  tagReviewPolicy: BrandTagReviewPolicy;
  autoApproveVerifiedBuyers: boolean;
  memberTagAccess: BrandMemberTagAccess;
};

export type CreatorLookEditTaggedProduct = TaggedProductInput & {
  reviewStatus: TagReviewStatus;
  rejectionReason: TagRejectionReason | null;
  rejectionNote: string | null;
  canReRequest: boolean;
  product: {
    id: string;
    name: string;
    brand: string;
    price: number;
    imageUrl: string | null;
  };
};

export type CreatorLookEditDetail = {
  id: string;
  imageUrls: string[];
  layout: PostLayout;
  category: LookCategory;
  discoveryStatus: LookDiscoveryStatus;
  caption: string | null;
  taggedProducts: CreatorLookEditTaggedProduct[];
};

export type TaggedProductPage<T> = {
  products: T[];
  nextCursor: string | null;
};

export type FeedTaggedProduct = {
  id: string;
  name: string;
  brand: string;
  price: number;
  imageUrl: string | null;
  sizeWorn: string | null;
};

export type FeedCreator = {
  id: string;
  name: string;
  handle: string;
  isApproved: boolean;
  heightCm: number | null;
};

export type CreatorLookFeedPost = {
  id: string;
  creator: FeedCreator;
  imageUrl: string;
  images: string[];
  image: ResponsiveImage;
  photos: ResponsiveImage[];
  layout: PostLayout;
  category: LookCategory;
  discoveryStatus: LookDiscoveryStatus | null;
  caption: string | null;
  likeCount: number;
  commentCount: number;
  saveCount: number;
  isLiked: boolean;
  isSaved: boolean;
  isFollowingCreator: boolean;
  taggedProducts: FeedTaggedProduct[];
  hashtags: string[];
  createdAt: Date;
  isTrending: boolean;
};

export type FeedPage = {
  posts: CreatorLookFeedPost[];
  nextCursor: string | null;
};

export type FeedCandidateSnapshot = {
  ids: string[];
  trendingIds: string[];
};

export type LookSearchPage = FeedPage & { total: number };

export type PostSuggestion = {
  id: string;
  imageUrl: string;
  caption: string | null;
  creator: { name: string; handle: string };
};

export type ListFeedInput = {
  tab: string;
  cursor?: string;
  limit: number;
  viewerId?: string;
};

export type CommentReplyRecord = {
  id: string;
  parentCommentId: string;
  userId: string;
  userName: string;
  userHandle: string;
  userAvatarUrl: string | null;
  body: string;
  createdAt: Date;
};

export type CommentRecord = {
  id: string;
  userId: string | null;
  userName: string;
  userHandle: string | null;
  userAvatarUrl: string | null;
  body: string;
  createdAt: Date;
  replyCount: number;
  previewReplies: CommentReplyRecord[];
};

export type AuthoredCommentRecord = CommentRecord & { userId: string; userHandle: string };

export type CommentPage = {
  comments: CommentRecord[];
  nextCursor: string | null;
};

export type CommentReplyPage = {
  replies: CommentReplyRecord[];
  nextCursor: string | null;
};

export type TrendingTag = {
  tag: string;
  postCount: number;
};

export type AdminLookCreator = {
  id: string;
  name: string;
  handle: string;
  contentFlagCount: number;
};

export type AdminLookSummary = {
  id: string;
  imageUrl: string;
  layout: PostLayout;
  category: LookCategory;
  discoveryStatus: LookDiscoveryStatus;
  caption: string | null;
  creator: AdminLookCreator;
  likeCount: number;
  commentCount: number;
  saveCount: number;
  createdAt: Date;
};

export type AdminLookPage = {
  items: AdminLookSummary[];
  nextCursor: string | null;
};

export type PostMetricBucket = {
  lookId: string;
  bucketStart: Date;
  likes: number;
  comments: number;
  saves: number;
  tagClicks: number;
};

export type PostTrendMeta = {
  id: string;
  creatorId: string;
  createdAt: Date;
};

export type PostBaselineSource = "post" | "global";

export type PostScoreBreakdown = {
  lookId: string;
  creatorId: string;
  recentActivity: {
    likes: number;
    comments: number;
    saves: number;
    tagClicks: number;
  };
  decayedActivity: number;
  previousWindowActivity: number;
  velocity: number;
  baseline: { source: PostBaselineSource; value: number };
  baselineLift: number;
  momentum: number;
  freshnessMultiplier: number;
  score: number;
};

export type PostTrendingEntry = { lookId: string; score: number };

export type CreatorMomentumEntry = { creatorId: string; momentum: number };

export type CandidateAffinityMeta = {
  id: string;
  creatorId: string;
  hashtags: string[];
};

export type ViewerAffinity = {
  followedCreatorIds: Set<string>;
  engagedCreatorIds: Set<string>;
  hashtagWeights: Map<string, number>;
};

export type TagMetricBucket = {
  tag: string;
  bucketStart: Date;
  postCount: number;
};

export type TagBaselineSource = "tag" | "global";

export type TagScoreBreakdown = {
  tag: string;
  recentActivity: { postCount: number };
  decayedActivity: number;
  previousWindowActivity: number;
  velocity: number;
  baseline: { source: TagBaselineSource; value: number };
  baselineLift: number;
  momentum: number;
  score: number;
};

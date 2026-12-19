import type { BrandStaffChange } from "@outfiqe/types";
import type { AnalyticsSignupMethod, OrderTrackingStage } from "@outfiqe/utils";

import type { OrderRefundOutcome } from "#constants/commerce.constants.js";
import type { LeaderboardCategory } from "#constants/leaderboard.constants.js";
import type {
  CreatorLeaderboardCategory,
  FulfilmentStatus,
  MessageKind,
  NotificationEntityType,
  NotificationSurface,
  NotificationType,
  OrderRefundMethod,
  SubscriptionStatus,
  SupportCategory,
  TagRejectionReason,
  UserRole,
  WithdrawRequestStatus,
} from "#generated/prisma/enums.js";

import type { DomainEvents } from "./event-bus.js";

export type DomainEvent = (typeof DomainEvents)[keyof typeof DomainEvents];

type FollowPayload = { followerId: string; followingId: string };

export type NotificationBroadcastPayload = {
  id: string;
  recipientId: string;
  actorId: string | null;
  type: NotificationType;
  entityType: NotificationEntityType | null;
  entityId: string | null;
  targetSurface: NotificationSurface | null;
  targetPath: string | null;
  organizationId: string | null;
  metadata: Record<string, unknown>;
  groupKey: string | null;
  actorCount: number;
  isRead: boolean;
  createdAt: string;
  updatedAt: string;
};

export type ChatSystemEventBroadcast = { type: string } & Record<string, unknown>;

export type MessageAttachmentBroadcast = {
  id: string;
  url: string;
  mimeType: string;
  width: number | null;
  height: number | null;
};

export type MessageBroadcastPayload = {
  id: string;
  conversationId: string;
  senderId: string;
  senderName: string;
  senderHandle: string | null;
  senderAvatarUrl: string | null;
  kind: MessageKind;
  systemEvent: ChatSystemEventBroadcast | null;
  outfitId: string | null;
  body: string | null;
  attachments: MessageAttachmentBroadcast[];
  createdAt: string;
  recipientIds: string[];
};

export type DomainEventPayloads = {
  [DomainEvents.USER_CREATED]: {
    userId: string;
    email: string;
    role?: UserRole;
    signupMethod: AnalyticsSignupMethod;
  };
  [DomainEvents.USER_DELETED]: { userId: string };
  [DomainEvents.USER_EMAIL_VERIFIED]: { userId: string; email: string };
  [DomainEvents.USER_PASSWORD_RESET]: { userId: string };
  [DomainEvents.BRAND_OWNER_REGISTERED]: { userId: string; brandId: string; email: string };
  [DomainEvents.CREATOR_APPROVED]: { userId: string };
  [DomainEvents.MUSE_APPLICATION_MORE_INFO_REQUESTED]: { userId: string; applicationId: string };
  [DomainEvents.MUSE_APPLICATION_INVITED]: { userId: string; inviteId: string };
  [DomainEvents.MUSE_ELIGIBILITY_REACHED]: { userId: string };
  [DomainEvents.ADMIN_REGISTERED]: { userId: string; email: string };
  [DomainEvents.LOOK_CREATED]: { lookId: string; creatorId: string; createdAt: string };
  [DomainEvents.LOOK_LIKED]: { lookId: string; creatorId: string; userId: string };
  [DomainEvents.LOOK_UNLIKED]: { lookId: string; creatorId: string; userId: string };
  [DomainEvents.LOOK_SAVED]: { lookId: string; creatorId: string; userId: string };
  [DomainEvents.LOOK_COMMENTED]: {
    lookId: string;
    creatorId: string;
    commentId: string;
    userId: string;
  };
  [DomainEvents.LOOK_COMMENT_REPLIED]: {
    lookId: string;
    creatorId: string;
    parentCommentId: string;
    parentCommentAuthorId: string;
    replyId: string;
    userId: string;
  };
  [DomainEvents.LOOK_VIEWED]: { lookId: string; creatorId: string; viewerId?: string };
  [DomainEvents.USER_FOLLOWED]: FollowPayload;
  [DomainEvents.USER_UNFOLLOWED]: FollowPayload;
  [DomainEvents.BRAND_FOLLOWED]: FollowPayload;
  [DomainEvents.BRAND_UNFOLLOWED]: FollowPayload;
  [DomainEvents.LEADERBOARD_BRAND_UPDATED]: { category: LeaderboardCategory; week: string };
  [DomainEvents.LEADERBOARD_CREATOR_UPDATED]: {
    category: CreatorLeaderboardCategory;
    week: string;
  };
  [DomainEvents.PRODUCT_PURCHASED]: { orderId: string; userId: string };
  [DomainEvents.PRODUCT_TAGGED]: { lookId: string; creatorId: string; productId: string };
  [DomainEvents.PRODUCT_TAG_SUBMITTED]: {
    lookId: string;
    creatorId: string;
    productId: string;
    brandId: string;
  };
  [DomainEvents.PRODUCT_TAG_APPROVED]: {
    tagId: string;
    lookId: string;
    creatorId: string;
    productId: string;
    auto: boolean;
  };
  [DomainEvents.PRODUCT_TAG_REJECTED]: {
    tagId: string;
    lookId: string;
    creatorId: string;
    productId: string;
    reason: TagRejectionReason;
    note: string | null;
  };
  [DomainEvents.PRODUCT_TAG_REVOKED]: {
    tagId: string;
    lookId: string;
    creatorId: string;
    productId: string;
    reason: TagRejectionReason;
    note: string | null;
  };
  [DomainEvents.TAG_REVIEW_REMINDER_DUE]: { brandId: string; pendingCount: number };
  [DomainEvents.SALE_GENERATED]: {
    orderItemId: string;
    creatorId: string;
    commissionAmount: number;
  };
  [DomainEvents.ACHIEVEMENT_UNLOCKED]: {
    userId: string;
    badgeId: string;
    badgeName: string;
    badgeIcon: string;
    xpReward: number;
    sponsorBrandName: string | null;
  };
  [DomainEvents.LEVEL_UP]: {
    userId: string;
    previousLevel: { level: number; name: string };
    currentLevel: { level: number; name: string; icon: string | null };
  };
  [DomainEvents.BRAND_APPLICATION_SUBMITTED]: { applicationId: string; brandName: string };
  [DomainEvents.ORDER_STATUS_CHANGED]: {
    orderId: string;
    userId: string;
    status: FulfilmentStatus;
    trackingStage?: OrderTrackingStage;
  };
  [DomainEvents.ORDER_REFUND_UPDATED]: {
    orderId: string;
    userId: string;
    refundId: string;
    amount: number;
    outcome: OrderRefundOutcome;
    method: OrderRefundMethod | null;
    emptiesOrder: boolean;
    productName?: string;
  };
  [DomainEvents.PRODUCT_REVIEWED]: {
    productId: string;
    reviewId: string;
    userId: string;
    rating: number;
  };
  [DomainEvents.WITHDRAW_REQUEST_STATUS_CHANGED]: {
    requestId: string;
    requestedById: string;
    actorId: string;
    status: WithdrawRequestStatus;
    amount: number;
    rejectionReason: string | null;
  };
  [DomainEvents.NOTIFICATION_CREATED]: NotificationBroadcastPayload;
  [DomainEvents.NOTIFICATION_UPDATED]: NotificationBroadcastPayload;
  [DomainEvents.CHAT_SETTINGS_UPDATED]: { userId: string; isChatEnabled: boolean };
  [DomainEvents.CHAT_BLOCK_LIST_UPDATED]: { userId: string };
  [DomainEvents.MESSAGE_CREATED]: MessageBroadcastPayload;
  [DomainEvents.CONVERSATION_MEMBER_REMOVED]: { conversationId: string; userId: string };
  [DomainEvents.PRESENCE_CHANGED]: {
    userId: string;
    isOnline: boolean;
    lastSeenAt: string | null;
  };
  [DomainEvents.CRM_ITEM_ASSIGNED]: {
    organizationId: string;
    itemKind: "task" | "ticket";
    itemId: string;
    title: string;
    assigneeUserId: string;
    assignedByUserId: string | null;
  };
  [DomainEvents.CRM_TICKET_CREATED]: {
    organizationId: string;
    ticketId: string;
    title: string;
    assigneeUserId: string | null;
    createdByUserId: string | null;
  };
  [DomainEvents.CRM_MEMBER_JOINED]: {
    organizationId: string;
    membershipId: string;
    userId: string;
  };
  [DomainEvents.CRM_MEMBERSHIP_ENDED]: {
    organizationId: string;
    userId: string;
  };
  [DomainEvents.BRAND_STAFF_ACCESS_CHANGED]: {
    organizationId: string;
    memberUserId: string;
    actorUserId: string | null;
    change: Exclude<BrandStaffChange, "JOINED">;
    roleName: string | null;
  };
  [DomainEvents.BRAND_STAFF_PRICE_DROPPED]: {
    brandId: string;
    productId: string;
    productName: string;
    actorUserId: string;
    priceBefore: number;
    priceAfter: number;
  };
  [DomainEvents.CRM_INVOICE_OPENED]: {
    organizationId: string;
    invoiceId: string;
    amount: number;
  };
  [DomainEvents.CRM_SUBSCRIPTION_LAPSED]: {
    organizationId: string;
    subscriptionId: string;
    status: CrmLapsedSubscriptionStatus;
  };
  [DomainEvents.SUPPORT_TICKET_CREATED]: {
    ticketId: string;
    ticketNumber: number;
    subject: string;
    category: SupportCategory;
  };
  [DomainEvents.SUPPORT_TICKET_ASSIGNED]: {
    ticketId: string;
    subject: string;
    assigneeUserId: string;
    assignedByUserId: string | null;
  };
  [DomainEvents.SUPPORT_TICKET_STAFF_REPLIED]: {
    ticketId: string;
    subject: string;
    requesterUserId: string | null;
  };
  [DomainEvents.SUPPORT_TICKET_CUSTOMER_REPLIED]: {
    ticketId: string;
    subject: string;
    assigneeUserId: string | null;
  };
  [DomainEvents.SUPPORT_TICKET_RESOLVED]: {
    ticketId: string;
    subject: string;
    requesterUserId: string | null;
  };
  [DomainEvents.COUPON_APPROVAL_REQUESTED]: {
    couponId: string;
    code: string;
    createdById: string;
    totalBudgetAmount: number | null;
  };
  [DomainEvents.COUPON_BUDGET_ALERT]: {
    couponId: string;
    code: string;
    thresholdPercent: number;
    spentAmount: number;
    totalBudgetAmount: number;
  };
  [DomainEvents.COUPON_REDEMPTION_FLAGGED]: {
    redemptionId: string;
    couponId: string;
    orderId: string;
    flagReason: string;
  };
  [DomainEvents.USER_SUSPENDED]: {
    userId: string;
    reason: string;
    expiresAt: string | null;
  };
  [DomainEvents.USER_UNSUSPENDED]: { userId: string };
  [DomainEvents.USER_BANNED]: { userId: string; reason: string };
  [DomainEvents.BRAND_SUSPENDED]: {
    brandId: string;
    reason: string;
    expiresAt: string | null;
  };
  [DomainEvents.BRAND_UNSUSPENDED]: { brandId: string };
};

export type CrmLapsedSubscriptionStatus = Extract<SubscriptionStatus, "PAST_DUE" | "CANCELED">;

export type DomainEventContext = { eventId: string };

export type DomainEventHandler<E extends DomainEvent> = (
  payload: DomainEventPayloads[E],
  context: DomainEventContext,
) => Promise<void>;

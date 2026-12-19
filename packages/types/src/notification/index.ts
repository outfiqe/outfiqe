import type { LogisticsAlertType, OrderTrackingStage } from "@outfiqe/utils";

export const NotificationType = {
  LOOK_LIKED: "LOOK_LIKED",
  LOOK_COMMENTED: "LOOK_COMMENTED",
  COMMENT_REPLIED: "COMMENT_REPLIED",
  NEW_FOLLOWER: "NEW_FOLLOWER",
  NEW_BRAND_FOLLOWER: "NEW_BRAND_FOLLOWER",
  ACHIEVEMENT_UNLOCKED: "ACHIEVEMENT_UNLOCKED",
  LEVEL_UP: "LEVEL_UP",
  COMMISSION_EARNED: "COMMISSION_EARNED",
  NEW_ORDER: "NEW_ORDER",
  ORDER_STATUS_CHANGED: "ORDER_STATUS_CHANGED",
  BRAND_APPLICATION_SUBMITTED: "BRAND_APPLICATION_SUBMITTED",
  PRODUCT_REVIEWED: "PRODUCT_REVIEWED",
  REVIEW_REQUESTED: "REVIEW_REQUESTED",
  WITHDRAW_REQUEST_APPROVED: "WITHDRAW_REQUEST_APPROVED",
  WITHDRAW_REQUEST_REJECTED: "WITHDRAW_REQUEST_REJECTED",
  WITHDRAW_REQUEST_PAID: "WITHDRAW_REQUEST_PAID",
  NEW_MESSAGE: "NEW_MESSAGE",
  CRM_ITEM_ASSIGNED: "CRM_ITEM_ASSIGNED",
  SUPPORT_TICKET_CREATED: "SUPPORT_TICKET_CREATED",
  SUPPORT_TICKET_ASSIGNED: "SUPPORT_TICKET_ASSIGNED",
  SUPPORT_TICKET_REPLY: "SUPPORT_TICKET_REPLY",
  SUPPORT_TICKET_RESOLVED: "SUPPORT_TICKET_RESOLVED",
  COUPON_APPROVAL_REQUESTED: "COUPON_APPROVAL_REQUESTED",
  COUPON_BUDGET_ALERT: "COUPON_BUDGET_ALERT",
  COUPON_REDEMPTION_FLAGGED: "COUPON_REDEMPTION_FLAGGED",
  PRODUCT_TAG_SUBMITTED: "PRODUCT_TAG_SUBMITTED",
  PRODUCT_TAG_APPROVED: "PRODUCT_TAG_APPROVED",
  PRODUCT_TAG_REJECTED: "PRODUCT_TAG_REJECTED",
  PRODUCT_TAG_REVOKED: "PRODUCT_TAG_REVOKED",
  PRODUCT_TAG_REVIEW_REMINDER: "PRODUCT_TAG_REVIEW_REMINDER",
  ANNOUNCEMENT: "ANNOUNCEMENT",
  CRM_TICKET_UNASSIGNED: "CRM_TICKET_UNASSIGNED",
  CRM_MEMBER_JOINED: "CRM_MEMBER_JOINED",
  CRM_INVOICE_DUE: "CRM_INVOICE_DUE",
  CRM_SUBSCRIPTION_PAST_DUE: "CRM_SUBSCRIPTION_PAST_DUE",
  CRM_SUBSCRIPTION_CANCELED: "CRM_SUBSCRIPTION_CANCELED",
  OUTFIT_BOARD_ACTIVITY: "OUTFIT_BOARD_ACTIVITY",
  OUTFIT_READY_TO_LOCK: "OUTFIT_READY_TO_LOCK",
  OUTFIT_LOCKED: "OUTFIT_LOCKED",
  OUTFIT_INVITED: "OUTFIT_INVITED",
  OUTFIT_SHARED: "OUTFIT_SHARED",
  OUTFIT_MADE_PUBLIC: "OUTFIT_MADE_PUBLIC",
  OUTFIT_ITEMS_SOLD_OUT: "OUTFIT_ITEMS_SOLD_OUT",
  OUTFIT_NEW_VERSION_AVAILABLE: "OUTFIT_NEW_VERSION_AVAILABLE",
  OUTFIT_OFFER_RECEIVED: "OUTFIT_OFFER_RECEIVED",
  OUTFIT_OFFER_ACCEPTED: "OUTFIT_OFFER_ACCEPTED",
  OUTFIT_OFFER_DECLINED: "OUTFIT_OFFER_DECLINED",
  OUTFIT_OFFER_EXPIRED: "OUTFIT_OFFER_EXPIRED",
  OUTFIT_OFFER_RELEASED: "OUTFIT_OFFER_RELEASED",
  OUTFIT_OFFER_REFUNDED: "OUTFIT_OFFER_REFUNDED",
  ACCOUNT_APPROVED: "ACCOUNT_APPROVED",
  ORDER_REFUND_ISSUED: "ORDER_REFUND_ISSUED",
  ORDER_REFUND_DETAILS_NEEDED: "ORDER_REFUND_DETAILS_NEEDED",
  LOGISTICS_STAFF_ALERT: "LOGISTICS_STAFF_ALERT",
  LOGISTICS_BRAND_NOTICE: "LOGISTICS_BRAND_NOTICE",
  ORDER_DELIVERY_LATE: "ORDER_DELIVERY_LATE",
  BRAND_STAFF_CHANGED: "BRAND_STAFF_CHANGED",
  BRAND_STAFF_PRICE_DROP: "BRAND_STAFF_PRICE_DROP",
  MUSE_APPLICATION_MORE_INFO_REQUESTED: "MUSE_APPLICATION_MORE_INFO_REQUESTED",
  MUSE_APPLICATION_INVITED: "MUSE_APPLICATION_INVITED",
  MUSE_ELIGIBILITY_REACHED: "MUSE_ELIGIBILITY_REACHED",
} as const;

export type NotificationType = (typeof NotificationType)[keyof typeof NotificationType];

export const NotificationEntityType = {
  LOOK: "LOOK",
  USER: "USER",
  ORDER: "ORDER",
  BRAND_APPLICATION: "BRAND_APPLICATION",
  BADGE: "BADGE",
  PRODUCT: "PRODUCT",
  WITHDRAW_REQUEST: "WITHDRAW_REQUEST",
  COUPON: "COUPON",
  CONVERSATION: "CONVERSATION",
  CRM_TASK: "CRM_TASK",
  CRM_TICKET: "CRM_TICKET",
  SUPPORT_TICKET: "SUPPORT_TICKET",
  ANNOUNCEMENT: "ANNOUNCEMENT",
  CRM_SUBSCRIPTION: "CRM_SUBSCRIPTION",
  CRM_SUBSCRIPTION_INVOICE: "CRM_SUBSCRIPTION_INVOICE",
  OUTFIT: "OUTFIT",
  OUTFIT_OFFER: "OUTFIT_OFFER",
} as const;

export type NotificationEntityType =
  (typeof NotificationEntityType)[keyof typeof NotificationEntityType];

export const ApprovedAccountKind = {
  CREATOR: "creator",
  BRAND: "brand",
} as const;

export type ApprovedAccountKind = (typeof ApprovedAccountKind)[keyof typeof ApprovedAccountKind];

export type BrandStaffChange = "JOINED" | "REACTIVATED" | "DEACTIVATED" | "ROLE_CHANGED";

export const CrmItemKind = {
  TASK: "task",
  TICKET: "ticket",
} as const;

export type CrmItemKind = (typeof CrmItemKind)[keyof typeof CrmItemKind];

export const NotificationSurface = {
  WEB: "WEB",
  ADMIN: "ADMIN",
} as const;

export type NotificationSurface = (typeof NotificationSurface)[keyof typeof NotificationSurface];

export const NotificationFeedScope = {
  ALL: "all",
  TENANT: "tenant",
} as const;

export type NotificationFeedScope =
  (typeof NotificationFeedScope)[keyof typeof NotificationFeedScope];

export type RecentActor = {
  id: string;
  name: string;
  handle: string;
  avatarUrl: string | null;
  isCreator?: boolean;
  brandId?: string | null;
};

export type NotificationMetadata = {
  refundId?: string;
  amount?: number;
  method?: string | null;
  orderReference?: string;
  emptiesOrder?: boolean;
  actor?: RecentActor;
  recentActors?: RecentActor[];
  lookImageUrl?: string;
  lookCaption?: string | null;
  lookOwnerHandle?: string;
  badgeName?: string;
  badgeIcon?: string;
  xpReward?: number;
  levelName?: string;
  levelIcon?: string | null;
  commissionAmount?: number;
  offerAmount?: number;
  orderTotal?: number;
  brandName?: string;
  status?: string;
  trackingStage?: OrderTrackingStage;
  logisticsAlertType?: LogisticsAlertType;
  logisticsAlertId?: string;
  trackingCode?: string | null;
  productName?: string;
  productImageUrl?: string | null;
  outfitTitle?: string | null;
  soldOutItemCount?: number;
  rating?: number;
  withdrawAmount?: number;
  rejectionReason?: string;
  messagePreview?: string;
  crmItemKind?: CrmItemKind;
  crmItemTitle?: string;
  crmOrganizationSubdomain?: string | null;
  crmOrganizationIsPlatformOrg?: boolean;
  crmOrganizationName?: string;
  crmMemberName?: string;
  crmInvoiceAmount?: number;
  supportSubject?: string;
  couponCode?: string;
  totalBudgetAmount?: number;
  spentAmount?: number;
  thresholdPercent?: number;
  flagReason?: string;
  tagRejectionReason?: string;
  tagRejectionNote?: string | null;
  tagAutoApproved?: boolean;
  pendingTagReviewCount?: number;
  announcementTitle?: string;
  announcementBody?: string;
  announcementTargetSurface?: NotificationSurface | null;
  announcementTargetPath?: string | null;
  announcementExpiresAt?: string | null;
  approvedAccountKind?: ApprovedAccountKind;
  brandStaffChange?: BrandStaffChange;
  brandStaffRoleName?: string | null;
  priceDropFrom?: number;
  priceDropTo?: number;
};

export type Notification = {
  id: string;
  recipientId: string;
  actorId: string | null;
  type: NotificationType;
  entityType: NotificationEntityType | null;
  entityId: string | null;
  targetSurface: NotificationSurface | null;
  targetPath: string | null;
  organizationId: string | null;
  metadata: NotificationMetadata;
  groupKey: string | null;
  actorCount: number;
  isRead: boolean;
  readAt: string | null;
  createdAt: string;
  updatedAt: string;
};

export type NotificationPage = {
  notifications: Notification[];
  nextCursor: string | null;
};

export type NotificationPreference = {
  type: NotificationType;
  enabled: boolean;
  pushEnabled: boolean;
};

export type NotificationChannelChanges = {
  enabled?: boolean;
  pushEnabled?: boolean;
};

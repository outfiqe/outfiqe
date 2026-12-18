import type { BrandStaffChange } from "@outfiqe/types";
import type { LogisticsAlertType, OrderTrackingStage } from "@outfiqe/utils";

import type {
  NotificationEntityType,
  NotificationSurface,
  NotificationType,
} from "#generated/prisma/enums.js";

import type { ApprovedAccountKind } from "./notification.constants.js";

export type NotificationActorSnapshot = {
  id: string;
  name: string;
  handle: string;
  avatarUrl: string | null;
  isCreator: boolean;
  brandId?: string | null;
};

export type NotificationMetadata = {
  refundId?: string;
  amount?: number;
  method?: string | null;
  orderReference?: string;
  emptiesOrder?: boolean;
  actor?: NotificationActorSnapshot;
  recentActors?: NotificationActorSnapshot[];
  lookImageUrl?: string;
  lookCaption?: string | null;
  lookOwnerHandle?: string;
  badgeName?: string;
  badgeIcon?: string;
  xpReward?: number;
  levelName?: string;
  levelIcon?: string | null;
  commissionAmount?: number;
  orderTotal?: number;
  brandName?: string;
  status?: string;
  trackingStage?: OrderTrackingStage;
  logisticsAlertType?: LogisticsAlertType;
  logisticsAlertId?: string;
  trackingCode?: string | null;
  productName?: string;
  productImageUrl?: string | null;
  rating?: number;
  withdrawAmount?: number;
  rejectionReason?: string;
  messagePreview?: string;
  outfitTitle?: string | null;
  soldOutItemCount?: number;
  offerAmount?: number;
  crmItemKind?: "task" | "ticket";
  crmItemTitle?: string;
  crmOrganizationSubdomain?: string | null;
  crmOrganizationIsPlatformOrg?: boolean;
  crmOrganizationName?: string;
  crmMemberName?: string;
  crmInvoiceAmount?: number;
  supportSubject?: string;
  couponCode?: string;
  totalBudgetAmount?: number | null;
  thresholdPercent?: number;
  spentAmount?: number;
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

export type NotificationRecord = {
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
  readAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
};

export type CreateIndividualNotificationInput = {
  recipientId: string;
  actorId?: string | null;
  type: NotificationType;
  entityType?: NotificationEntityType | null;
  entityId?: string | null;
  metadata: NotificationMetadata;
  recipientIsStaff?: boolean;
  organizationId?: string | null;
  sourceEventId?: string;
};

export type StaffNotificationInput = Omit<
  CreateIndividualNotificationInput,
  "recipientId" | "organizationId"
>;

export type NotificationMembershipGrant = {
  isPlatformOrganization: boolean;
  isOwner: boolean;
  permissionKeys: readonly string[];
};

export type NotificationRecipientAudience = {
  isStaffAccount: boolean;
  isShopperAccount: boolean;
  isApprovedCreator: boolean;
  isBrandMember: boolean;
  membershipGrants: readonly NotificationMembershipGrant[];
};

export type NotificationOrganizationFilter = {
  organizationId?: string;
};

export type PersistNotificationTarget = {
  targetSurface: NotificationSurface | null;
  targetPath: string | null;
};

export type UpsertGroupInput = {
  recipientId: string;
  actorId: string;
  actor: NotificationActorSnapshot;
  type: NotificationType;
  entityType?: NotificationEntityType | null;
  entityId?: string | null;
  groupKey: string;
  metadata: NotificationMetadata;
};

export type RetractGroupActorInput = {
  recipientId: string;
  groupKey: string;
  actorId: string;
};

export type BroadcastNotificationInput = {
  type: NotificationType;
  entityType?: NotificationEntityType | null;
  entityId?: string | null;
  metadata: NotificationMetadata;
  recipientIds: string[];
};

export type CreateManyForBroadcastRow = PersistNotificationTarget & {
  recipientId: string;
  type: NotificationType;
  entityType?: NotificationEntityType | null;
  entityId?: string | null;
  metadata: NotificationMetadata;
};

export type NotificationPage = {
  notifications: NotificationRecord[];
  nextCursor: string | null;
};

export type NotificationFeedCursor = {
  updatedAt: string;
  id: string;
};

export type NotificationPreferenceView = {
  type: NotificationType;
  enabled: boolean;
  pushEnabled: boolean;
};

export type NotificationChannelChanges = {
  enabled?: boolean;
  pushEnabled?: boolean;
};

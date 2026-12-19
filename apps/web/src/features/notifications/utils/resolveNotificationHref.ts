import {
  CrmItemKind,
  type Notification,
  NotificationSurface,
  NotificationType,
} from "@outfiqe/types";
import { isExternalNotificationPath } from "@outfiqe/utils";
import { isPast } from "date-fns/isPast";

import { ADMIN_URL } from "@/features/auth/utils/getDefaultRoute";
import { lookPermalinkPath } from "@/features/explore";

import {
  ADMIN_APP_ROUTES,
  adminSupportTicketPath,
  brandProfilePath,
  conversationPath,
  creatorLookEditPath,
  creatorProfilePath,
  customerSupportTicketPath,
  orderDetailPath,
  outfitBuildPath,
  productReviewPath,
  WEB_NOTIFICATION_ROUTES,
} from "./notificationRoutes";

const adminAppPath = (path: string): string => `${ADMIN_URL}${path}`;

export const resolveNotificationHref = (
  notification: Notification,
  ownHandle: string | undefined,
  isStaff = false,
): string | null => {
  const { metadata, entityId } = notification;

  switch (notification.type) {
    case NotificationType.LOOK_LIKED:
    case NotificationType.LOOK_COMMENTED:
      return ownHandle && entityId
        ? lookPermalinkPath(ownHandle, entityId)
        : WEB_NOTIFICATION_ROUTES.dashboardProfile;
    case NotificationType.COMMENT_REPLIED: {
      const lookHandle = metadata.lookOwnerHandle ?? metadata.actor?.handle;
      return lookHandle && entityId
        ? lookPermalinkPath(lookHandle, entityId)
        : WEB_NOTIFICATION_ROUTES.dashboardProfile;
    }
    case NotificationType.NEW_FOLLOWER:
    case NotificationType.NEW_BRAND_FOLLOWER: {
      const follower = metadata.recentActors?.[0] ?? metadata.actor;
      if (follower?.isCreator && follower.handle) return creatorProfilePath(follower.handle);
      if (follower?.brandId) return brandProfilePath(follower.brandId);
      return WEB_NOTIFICATION_ROUTES.dashboardProfile;
    }
    case NotificationType.ACHIEVEMENT_UNLOCKED:
      return WEB_NOTIFICATION_ROUTES.badges;
    case NotificationType.LEVEL_UP:
      return WEB_NOTIFICATION_ROUTES.progress;
    case NotificationType.COMMISSION_EARNED:
      return WEB_NOTIFICATION_ROUTES.earnings;
    case NotificationType.NEW_ORDER:
    case NotificationType.LOGISTICS_BRAND_NOTICE:
      return WEB_NOTIFICATION_ROUTES.manageOrders;
    case NotificationType.BRAND_STAFF_PRICE_DROP:
      return WEB_NOTIFICATION_ROUTES.brandProducts;
    case NotificationType.ORDER_STATUS_CHANGED:
    case NotificationType.ORDER_REFUND_ISSUED:
    case NotificationType.ORDER_REFUND_DETAILS_NEEDED:
    case NotificationType.ORDER_DELIVERY_LATE:
      return entityId
        ? orderDetailPath(WEB_NOTIFICATION_ROUTES.ordersList, entityId)
        : WEB_NOTIFICATION_ROUTES.ordersList;
    case NotificationType.PRODUCT_REVIEWED:
      return WEB_NOTIFICATION_ROUTES.brandProducts;
    case NotificationType.REVIEW_REQUESTED:
      return entityId ? productReviewPath(entityId) : null;
    case NotificationType.WITHDRAW_REQUEST_APPROVED:
    case NotificationType.WITHDRAW_REQUEST_REJECTED:
    case NotificationType.WITHDRAW_REQUEST_PAID:
      return WEB_NOTIFICATION_ROUTES.wallet;
    case NotificationType.ACCOUNT_APPROVED:
      return WEB_NOTIFICATION_ROUTES.dashboardOverview;
    case NotificationType.MUSE_APPLICATION_MORE_INFO_REQUESTED:
    case NotificationType.MUSE_APPLICATION_INVITED:
    case NotificationType.MUSE_ELIGIBILITY_REACHED:
      return WEB_NOTIFICATION_ROUTES.museApplication;
    case NotificationType.NEW_MESSAGE:
      return entityId ? conversationPath(entityId) : WEB_NOTIFICATION_ROUTES.messagesList;
    case NotificationType.SUPPORT_TICKET_REPLY:
    case NotificationType.SUPPORT_TICKET_RESOLVED:
      return isStaff
        ? adminSupportTicketPath(ADMIN_URL, entityId)
        : customerSupportTicketPath(entityId);
    case NotificationType.BRAND_APPLICATION_SUBMITTED:
      return adminAppPath(ADMIN_APP_ROUTES.brandApplications);
    case NotificationType.SUPPORT_TICKET_CREATED:
    case NotificationType.SUPPORT_TICKET_ASSIGNED:
      return adminSupportTicketPath(ADMIN_URL, entityId);
    case NotificationType.CRM_ITEM_ASSIGNED:
      return adminAppPath(
        metadata.crmItemKind === CrmItemKind.TASK
          ? ADMIN_APP_ROUTES.crmTasks
          : `${ADMIN_APP_ROUTES.crmSupport}${entityId ? `/${entityId}` : ""}`,
      );
    case NotificationType.COUPON_APPROVAL_REQUESTED:
    case NotificationType.COUPON_BUDGET_ALERT:
      return adminAppPath(ADMIN_APP_ROUTES.coupons);
    case NotificationType.LOGISTICS_STAFF_ALERT:
      return adminAppPath(ADMIN_APP_ROUTES.logisticsAlerts);
    case NotificationType.BRAND_STAFF_CHANGED:
      return adminAppPath(ADMIN_APP_ROUTES.brandStaff);
    case NotificationType.COUPON_REDEMPTION_FLAGGED:
      return entityId
        ? adminAppPath(orderDetailPath(ADMIN_APP_ROUTES.ordersList, entityId))
        : adminAppPath(ADMIN_APP_ROUTES.coupons);
    case NotificationType.PRODUCT_TAG_APPROVED:
      return ownHandle && entityId
        ? lookPermalinkPath(ownHandle, entityId)
        : WEB_NOTIFICATION_ROUTES.dashboardProfile;
    case NotificationType.PRODUCT_TAG_REJECTED:
    case NotificationType.PRODUCT_TAG_REVOKED:
      return ownHandle && entityId
        ? creatorLookEditPath(ownHandle, entityId)
        : WEB_NOTIFICATION_ROUTES.dashboardProfile;
    case NotificationType.PRODUCT_TAG_SUBMITTED:
    case NotificationType.PRODUCT_TAG_REVIEW_REMINDER:
      return WEB_NOTIFICATION_ROUTES.tagReviews;
    case NotificationType.OUTFIT_BOARD_ACTIVITY:
    case NotificationType.OUTFIT_READY_TO_LOCK:
    case NotificationType.OUTFIT_LOCKED:
    case NotificationType.OUTFIT_INVITED:
    case NotificationType.OUTFIT_SHARED:
    case NotificationType.OUTFIT_MADE_PUBLIC:
    case NotificationType.OUTFIT_ITEMS_SOLD_OUT:
    case NotificationType.OUTFIT_NEW_VERSION_AVAILABLE:
      return entityId ? outfitBuildPath(entityId) : WEB_NOTIFICATION_ROUTES.buildsList;
    case NotificationType.OUTFIT_OFFER_RECEIVED:
    case NotificationType.OUTFIT_OFFER_ACCEPTED:
    case NotificationType.OUTFIT_OFFER_DECLINED:
    case NotificationType.OUTFIT_OFFER_EXPIRED:
    case NotificationType.OUTFIT_OFFER_REFUNDED:
      return WEB_NOTIFICATION_ROUTES.offers;
    case NotificationType.OUTFIT_OFFER_RELEASED:
      return WEB_NOTIFICATION_ROUTES.wallet;
    default:
      return null;
  }
};

export const isFullPageNavHref = (href: string): boolean =>
  /^https?:\/\//.test(href) || href === ADMIN_URL || href.startsWith(`${ADMIN_URL}/`);

export type NotificationNavigation = { href: string; fullPage: boolean; external: boolean };

const TYPES_RESOLVED_FROM_CURRENT_LOGIC = new Set<NotificationType>([
  NotificationType.NEW_FOLLOWER,
  NotificationType.NEW_BRAND_FOLLOWER,
  NotificationType.COMMENT_REPLIED,
]);

const isExpiredAnnouncement = (notification: Notification): boolean => {
  if (notification.type !== NotificationType.ANNOUNCEMENT) return false;
  const expiresAt = notification.metadata.announcementExpiresAt;
  return Boolean(expiresAt && isPast(new Date(expiresAt)));
};

export const resolveNotificationNavigation = (
  notification: Notification,
  ownHandle: string | undefined,
  isStaff: boolean,
): NotificationNavigation | null => {
  if (isExpiredAnnouncement(notification)) return null;

  if (isExternalNotificationPath(notification.targetPath)) {
    return { href: notification.targetPath as string, fullPage: false, external: true };
  }

  const ignoreStoredTarget = TYPES_RESOLVED_FROM_CURRENT_LOGIC.has(notification.type);

  if (notification.targetPath && !ignoreStoredTarget) {
    return notification.targetSurface === NotificationSurface.WEB
      ? { href: notification.targetPath, fullPage: false, external: false }
      : { href: `${ADMIN_URL}${notification.targetPath}`, fullPage: true, external: false };
  }

  const legacyHref = resolveNotificationHref(notification, ownHandle, isStaff);
  if (!legacyHref) return null;
  return { href: legacyHref, fullPage: isFullPageNavHref(legacyHref), external: false };
};

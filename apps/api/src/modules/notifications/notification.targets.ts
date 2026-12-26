import { env } from "#config/env.config.js";
import { NotificationSurface, NotificationType } from "#generated/prisma/enums.js";
import { buildOrganizationAdminUrl } from "#modules/crm-access/crm-access.utils.js";

import type { NotificationMetadata } from "./notification.types.js";

export type NotificationTarget = {
  surface: NotificationSurface | null;
  path: string;
};

type ResolveNotificationTargetInput = {
  type: NotificationType;
  entityId: string | null;
  metadata: NotificationMetadata;
  recipientIsStaff?: boolean;
};

const CRM_TASK_ITEM_KIND = "task";
const STAFF_RECIPIENT = true;

const WEB_ROUTES = {
  dashboardOverview: "/overview",
  dashboardProfile: "/profile",
  badges: "/badges",
  progress: "/progress",
  earnings: "/earnings",
  wallet: "/wallet",
  manageOrders: "/manage-orders",
  ordersList: "/orders",
  brandProducts: "/products",
  messagesList: "/messages",
  supportList: "/support",
  buildsList: "/builds",
  offers: "/offers",
  museApplication: "/muse/apply",
} as const;

const ADMIN_ROUTES = {
  brandApplications: "/platform/brand-applications",
  supportList: "/support",
  crmHome: "/crm",
  crmTasks: "/crm/tasks",
  crmSupport: "/crm/support",
  crmBilling: "/crm/billing",
  coupons: "/coupons",
  ordersList: "/orders",
  logisticsAlerts: "/logistics/alerts",
  brandStaff: "/brand/staff",
} as const;

const web = (path: string): NotificationTarget => ({ surface: NotificationSurface.WEB, path });
const admin = (path: string): NotificationTarget => ({ surface: NotificationSurface.ADMIN, path });

const webEntityTarget = (listPath: string, entityId: string | null): NotificationTarget =>
  entityId ? web(`${listPath}/${entityId}`) : web(listPath);

const lookPermalink = (creatorHandle: string, lookId: string): string =>
  `/creator/${creatorHandle}?look=${lookId}`;

const productReviewFormPath = (productId: string): string =>
  `/product/${productId}?review=write#reviews`;

const followerProfileTarget = (follower: NotificationMetadata["actor"]): NotificationTarget => {
  if (follower?.handle && !follower.brandId) return web(`/creator/${follower.handle}`);
  if (follower?.brandId) return web(`/brand/${follower.brandId}`);
  return web(WEB_ROUTES.dashboardProfile);
};

const ownLookTarget = (
  metadata: NotificationMetadata,
  entityId: string | null,
): NotificationTarget =>
  metadata.lookOwnerHandle && entityId
    ? web(lookPermalink(metadata.lookOwnerHandle, entityId))
    : web(WEB_ROUTES.dashboardProfile);

const commentReplyTarget = (
  metadata: NotificationMetadata,
  entityId: string | null,
): NotificationTarget => {
  const lookHandle = metadata.lookOwnerHandle ?? metadata.actor?.handle;
  return lookHandle && entityId
    ? web(lookPermalink(lookHandle, entityId))
    : web(WEB_ROUTES.dashboardProfile);
};

const announcementTarget = (metadata: NotificationMetadata): NotificationTarget | null => {
  if (!metadata.announcementTargetPath) return null;
  return {
    surface: metadata.announcementTargetSurface ?? null,
    path: metadata.announcementTargetPath,
  };
};

const organizationAdminTarget = (
  metadata: NotificationMetadata,
  path: string,
): NotificationTarget => {
  if (!metadata.crmOrganizationSubdomain) return admin(path);

  return admin(
    buildOrganizationAdminUrl(
      {
        subdomain: metadata.crmOrganizationSubdomain,
        isPlatformOrg: metadata.crmOrganizationIsPlatformOrg ?? false,
      },
      path,
      env.ADMIN_URL,
      env.TENANT_BASE_DOMAIN,
    ),
  );
};

const crmTicketPath = (ticketId: string | null): string =>
  ticketId ? `${ADMIN_ROUTES.crmSupport}/${ticketId}` : ADMIN_ROUTES.crmSupport;

const crmItemAssignedTarget = (
  metadata: NotificationMetadata,
  entityId: string | null,
): NotificationTarget =>
  organizationAdminTarget(
    metadata,
    metadata.crmItemKind === CRM_TASK_ITEM_KIND ? ADMIN_ROUTES.crmTasks : crmTicketPath(entityId),
  );

const supportTicketTarget = (
  entityId: string | null,
  recipientIsStaff: boolean,
): NotificationTarget => {
  if (recipientIsStaff) {
    return entityId
      ? admin(`${ADMIN_ROUTES.supportList}/${entityId}`)
      : admin(ADMIN_ROUTES.supportList);
  }
  return entityId
    ? web(`${WEB_ROUTES.supportList}?ticket=${entityId}`)
    : web(WEB_ROUTES.supportList);
};

export const resolveNotificationTarget = ({
  type,
  entityId,
  metadata,
  recipientIsStaff = false,
}: ResolveNotificationTargetInput): NotificationTarget | null => {
  switch (type) {
    case NotificationType.LOOK_LIKED:
    case NotificationType.LOOK_COMMENTED:
      return ownLookTarget(metadata, entityId);
    case NotificationType.COMMENT_REPLIED:
      return commentReplyTarget(metadata, entityId);
    case NotificationType.NEW_FOLLOWER:
    case NotificationType.NEW_BRAND_FOLLOWER:
      return followerProfileTarget(metadata.recentActors?.[0] ?? metadata.actor);
    case NotificationType.ACHIEVEMENT_UNLOCKED:
      return web(WEB_ROUTES.badges);
    case NotificationType.LEVEL_UP:
      return web(WEB_ROUTES.progress);
    case NotificationType.COMMISSION_EARNED:
      return web(WEB_ROUTES.earnings);
    case NotificationType.NEW_ORDER:
      return web(WEB_ROUTES.manageOrders);
    case NotificationType.ORDER_STATUS_CHANGED:
    case NotificationType.ORDER_REFUND_ISSUED:
    case NotificationType.ORDER_REFUND_DETAILS_NEEDED:
      return webEntityTarget(WEB_ROUTES.ordersList, entityId);
    case NotificationType.PRODUCT_REVIEWED:
      return web(WEB_ROUTES.brandProducts);
    case NotificationType.REVIEW_REQUESTED:
      return entityId ? web(productReviewFormPath(entityId)) : null;
    case NotificationType.WITHDRAW_REQUEST_APPROVED:
    case NotificationType.WITHDRAW_REQUEST_REJECTED:
    case NotificationType.WITHDRAW_REQUEST_PAID:
      return web(WEB_ROUTES.wallet);
    case NotificationType.ACCOUNT_APPROVED:
      return web(WEB_ROUTES.dashboardOverview);
    case NotificationType.MUSE_APPLICATION_MORE_INFO_REQUESTED:
    case NotificationType.MUSE_APPLICATION_INVITED:
    case NotificationType.MUSE_ELIGIBILITY_REACHED:
      return web(WEB_ROUTES.museApplication);
    case NotificationType.NEW_MESSAGE:
      return webEntityTarget(WEB_ROUTES.messagesList, entityId);
    case NotificationType.SUPPORT_TICKET_REPLY:
    case NotificationType.SUPPORT_TICKET_RESOLVED:
      return supportTicketTarget(entityId, recipientIsStaff);
    case NotificationType.SUPPORT_TICKET_CREATED:
    case NotificationType.SUPPORT_TICKET_ASSIGNED:
      return supportTicketTarget(entityId, STAFF_RECIPIENT);
    case NotificationType.BRAND_APPLICATION_SUBMITTED:
      return admin(ADMIN_ROUTES.brandApplications);
    case NotificationType.CRM_ITEM_ASSIGNED:
      return crmItemAssignedTarget(metadata, entityId);
    case NotificationType.CRM_TICKET_UNASSIGNED:
      return organizationAdminTarget(metadata, crmTicketPath(entityId));
    case NotificationType.CRM_MEMBER_JOINED:
      return organizationAdminTarget(metadata, ADMIN_ROUTES.crmHome);
    case NotificationType.CRM_INVOICE_DUE:
    case NotificationType.CRM_SUBSCRIPTION_PAST_DUE:
    case NotificationType.CRM_SUBSCRIPTION_CANCELED:
      return organizationAdminTarget(metadata, ADMIN_ROUTES.crmBilling);
    case NotificationType.COUPON_APPROVAL_REQUESTED:
    case NotificationType.COUPON_BUDGET_ALERT:
      return admin(ADMIN_ROUTES.coupons);
    case NotificationType.LOGISTICS_STAFF_ALERT:
      return admin(ADMIN_ROUTES.logisticsAlerts);
    case NotificationType.LOGISTICS_BRAND_NOTICE:
      return web(WEB_ROUTES.manageOrders);
    case NotificationType.BRAND_STAFF_CHANGED:
      return admin(ADMIN_ROUTES.brandStaff);
    case NotificationType.BRAND_STAFF_PRICE_DROP:
      return web(WEB_ROUTES.brandProducts);
    case NotificationType.ORDER_DELIVERY_LATE:
      return webEntityTarget(WEB_ROUTES.ordersList, entityId);
    case NotificationType.COUPON_REDEMPTION_FLAGGED:
      return entityId
        ? admin(`${ADMIN_ROUTES.ordersList}/${entityId}`)
        : admin(ADMIN_ROUTES.coupons);
    case NotificationType.ANNOUNCEMENT:
      return announcementTarget(metadata);
    case NotificationType.OUTFIT_BOARD_ACTIVITY:
    case NotificationType.OUTFIT_READY_TO_LOCK:
    case NotificationType.OUTFIT_LOCKED:
    case NotificationType.OUTFIT_INVITED:
    case NotificationType.OUTFIT_SHARED:
    case NotificationType.OUTFIT_MADE_PUBLIC:
    case NotificationType.OUTFIT_ITEMS_SOLD_OUT:
    case NotificationType.OUTFIT_NEW_VERSION_AVAILABLE:
      return webEntityTarget(WEB_ROUTES.buildsList, entityId);
    case NotificationType.OUTFIT_OFFER_RECEIVED:
    case NotificationType.OUTFIT_OFFER_ACCEPTED:
    case NotificationType.OUTFIT_OFFER_DECLINED:
    case NotificationType.OUTFIT_OFFER_EXPIRED:
    case NotificationType.OUTFIT_OFFER_REFUNDED:
      return web(WEB_ROUTES.offers);
    case NotificationType.OUTFIT_OFFER_RELEASED:
      return web(WEB_ROUTES.wallet);
    default:
      return null;
  }
};

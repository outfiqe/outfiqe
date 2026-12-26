import { describe, expect, it } from "vitest";

import { env } from "#config/env.config.js";
import { NotificationSurface, NotificationType } from "#generated/prisma/enums.js";
import { buildOrganizationAdminUrl } from "#modules/crm-access/crm-access.utils.js";

import { resolveNotificationTarget } from "./notification.targets.js";
import type { NotificationMetadata } from "./notification.types.js";

const resolve = (
  type: NotificationType,
  entityId: string | null = null,
  metadata: NotificationMetadata = {},
  recipientIsStaff = false,
) => resolveNotificationTarget({ type, entityId, metadata, recipientIsStaff });

describe("resolveNotificationTarget", () => {
  it("sends offer updates to the offers page and released offer money to the wallet", () => {
    expect(resolve(NotificationType.OUTFIT_OFFER_RECEIVED, "offer-1")).toEqual({
      surface: NotificationSurface.WEB,
      path: "/offers",
    });
    expect(resolve(NotificationType.OUTFIT_OFFER_REFUNDED, "offer-1")).toEqual({
      surface: NotificationSurface.WEB,
      path: "/offers",
    });
    expect(resolve(NotificationType.OUTFIT_OFFER_RELEASED, "offer-1")).toEqual({
      surface: NotificationSurface.WEB,
      path: "/wallet",
    });
  });

  it("deep-links a like or comment on your own look to that drop on your profile", () => {
    expect(resolve(NotificationType.LOOK_LIKED, "look-1", { lookOwnerHandle: "mun" })).toEqual({
      surface: NotificationSurface.WEB,
      path: "/creator/mun?look=look-1",
    });

    expect(resolve(NotificationType.LOOK_COMMENTED, "look-2", { lookOwnerHandle: "mun" })).toEqual({
      surface: NotificationSurface.WEB,
      path: "/creator/mun?look=look-2",
    });
  });

  it("deep-links a comment reply to the look owner's drop", () => {
    expect(
      resolve(NotificationType.COMMENT_REPLIED, "look-3", { lookOwnerHandle: "jane" }),
    ).toEqual({ surface: NotificationSurface.WEB, path: "/creator/jane?look=look-3" });
  });

  it("deep-links a comment reply to the replier's drop when the look owner handle is missing", () => {
    expect(
      resolve(NotificationType.COMMENT_REPLIED, "look-3", {
        actor: { id: "u2", name: "Jane", handle: "jane", avatarUrl: null, isCreator: true },
      }),
    ).toEqual({ surface: NotificationSurface.WEB, path: "/creator/jane?look=look-3" });
  });

  it("falls back to the dashboard profile for a comment reply with no handle at all", () => {
    expect(resolve(NotificationType.COMMENT_REPLIED, "look-3")).toEqual({
      surface: NotificationSurface.WEB,
      path: "/profile",
    });
  });

  it("falls back to the dashboard profile for a look notification with no owner handle", () => {
    expect(resolve(NotificationType.LOOK_LIKED, "look-1")).toEqual({
      surface: NotificationSurface.WEB,
      path: "/profile",
    });
  });

  it("routes a new follower who is a muse to their muse profile", () => {
    expect(
      resolve(NotificationType.NEW_FOLLOWER, "u1", {
        recentActors: [
          { id: "u1", name: "Jane", handle: "jane", avatarUrl: null, isCreator: true },
        ],
      }),
    ).toEqual({ surface: NotificationSurface.WEB, path: "/creator/jane" });
  });

  it("routes a new follower who owns a brand to that brand's page", () => {
    expect(
      resolve(NotificationType.NEW_FOLLOWER, "u1", {
        recentActors: [
          {
            id: "u1",
            name: "John Rai",
            handle: "johnrai",
            avatarUrl: null,
            isCreator: false,
            brandId: "brand-7",
          },
        ],
      }),
    ).toEqual({ surface: NotificationSurface.WEB, path: "/brand/brand-7" });
  });

  it("routes a new brand follower who is a muse to their muse profile", () => {
    expect(
      resolve(NotificationType.NEW_BRAND_FOLLOWER, "u1", {
        recentActors: [
          { id: "u1", name: "Anjesh", handle: "anjeshghimire", avatarUrl: null, isCreator: true },
        ],
      }),
    ).toEqual({ surface: NotificationSurface.WEB, path: "/creator/anjeshghimire" });
  });

  it("routes a new follower who is a member to their public profile", () => {
    expect(
      resolve(NotificationType.NEW_FOLLOWER, "u1", {
        recentActors: [
          {
            id: "u1",
            name: "Shopper",
            handle: "shopper",
            avatarUrl: null,
            isCreator: false,
            brandId: null,
          },
        ],
      }),
    ).toEqual({ surface: NotificationSurface.WEB, path: "/creator/shopper" });
  });

  it("routes a follower without a handle or a brand to the dashboard profile", () => {
    expect(
      resolve(NotificationType.NEW_FOLLOWER, "u1", {
        recentActors: [
          {
            id: "u1",
            name: "Shopper",
            handle: "",
            avatarUrl: null,
            isCreator: false,
            brandId: null,
          },
        ],
      }),
    ).toEqual({ surface: NotificationSurface.WEB, path: "/profile" });
  });

  it("sends a welcome after approval to the web dashboard overview", () => {
    expect(resolve(NotificationType.ACCOUNT_APPROVED)).toEqual({
      surface: NotificationSurface.WEB,
      path: "/overview",
    });
  });

  it("sends a request for more muse application information to the application page", () => {
    expect(resolve(NotificationType.MUSE_APPLICATION_MORE_INFO_REQUESTED)).toEqual({
      surface: NotificationSurface.WEB,
      path: "/muse/apply",
    });
  });

  it("sends a muse invitation to the application page", () => {
    expect(resolve(NotificationType.MUSE_APPLICATION_INVITED)).toEqual({
      surface: NotificationSurface.WEB,
      path: "/muse/apply",
    });
  });

  it("sends a muse eligibility notice to the application page", () => {
    expect(resolve(NotificationType.MUSE_ELIGIBILITY_REACHED)).toEqual({
      surface: NotificationSurface.WEB,
      path: "/muse/apply",
    });
  });

  it("routes gamification, commission and order types to their web dashboard pages", () => {
    expect(resolve(NotificationType.ACHIEVEMENT_UNLOCKED)).toEqual({
      surface: NotificationSurface.WEB,
      path: "/badges",
    });
    expect(resolve(NotificationType.LEVEL_UP)).toEqual({
      surface: NotificationSurface.WEB,
      path: "/progress",
    });
    expect(resolve(NotificationType.COMMISSION_EARNED)).toEqual({
      surface: NotificationSurface.WEB,
      path: "/earnings",
    });
    expect(resolve(NotificationType.NEW_ORDER)).toEqual({
      surface: NotificationSurface.WEB,
      path: "/manage-orders",
    });
    expect(resolve(NotificationType.BRAND_STAFF_CHANGED)).toEqual({
      surface: NotificationSurface.ADMIN,
      path: "/brand/staff",
    });
    expect(resolve(NotificationType.BRAND_STAFF_PRICE_DROP)).toEqual({
      surface: NotificationSurface.WEB,
      path: "/products",
    });
    expect(resolve(NotificationType.ORDER_STATUS_CHANGED, "order-9")).toEqual({
      surface: NotificationSurface.WEB,
      path: "/orders/order-9",
    });
    expect(resolve(NotificationType.WITHDRAW_REQUEST_PAID)).toEqual({
      surface: NotificationSurface.WEB,
      path: "/wallet",
    });
  });

  it("deep-links a new message to its conversation", () => {
    expect(resolve(NotificationType.NEW_MESSAGE, "conversation-1")).toEqual({
      surface: NotificationSurface.WEB,
      path: "/messages/conversation-1",
    });
    expect(resolve(NotificationType.NEW_MESSAGE, null)).toEqual({
      surface: NotificationSurface.WEB,
      path: "/messages",
    });
  });

  it("routes staff-only types into the admin app", () => {
    expect(resolve(NotificationType.BRAND_APPLICATION_SUBMITTED)).toEqual({
      surface: NotificationSurface.ADMIN,
      path: "/platform/brand-applications",
    });
    expect(resolve(NotificationType.SUPPORT_TICKET_CREATED, "ticket-9")).toEqual({
      surface: NotificationSurface.ADMIN,
      path: "/support/ticket-9",
    });
    expect(resolve(NotificationType.CRM_ITEM_ASSIGNED, "task-1", { crmItemKind: "task" })).toEqual({
      surface: NotificationSurface.ADMIN,
      path: "/crm/tasks",
    });
    expect(
      resolve(NotificationType.CRM_ITEM_ASSIGNED, "ticket-1", { crmItemKind: "ticket" }),
    ).toEqual({ surface: NotificationSurface.ADMIN, path: "/crm/support/ticket-1" });
    expect(resolve(NotificationType.CRM_ITEM_ASSIGNED, null, { crmItemKind: "ticket" })).toEqual({
      surface: NotificationSurface.ADMIN,
      path: "/crm/support",
    });
    expect(resolve(NotificationType.COUPON_APPROVAL_REQUESTED)).toEqual({
      surface: NotificationSurface.ADMIN,
      path: "/coupons",
    });
    expect(resolve(NotificationType.COUPON_REDEMPTION_FLAGGED, "order-4")).toEqual({
      surface: NotificationSurface.ADMIN,
      path: "/orders/order-4",
    });
  });

  it("points a CRM item assignment at the tenant's own subdomain, not a same-origin relative path", () => {
    const expectedUrl = buildOrganizationAdminUrl(
      { subdomain: "acme", isPlatformOrg: false },
      "/crm/tasks",
      env.ADMIN_URL,
      env.TENANT_BASE_DOMAIN,
    );

    expect(
      resolve(NotificationType.CRM_ITEM_ASSIGNED, "task-1", {
        crmItemKind: "task",
        crmOrganizationSubdomain: "acme",
        crmOrganizationIsPlatformOrg: false,
      }),
    ).toEqual({ surface: NotificationSurface.ADMIN, path: expectedUrl });
    expect(expectedUrl).not.toBe("/crm/tasks");
  });

  it("points each tenant staff notification at the right page on that tenant's admin", () => {
    const tenantMetadata = {
      crmOrganizationSubdomain: "acme",
      crmOrganizationIsPlatformOrg: false,
    };
    const tenantAdminUrl = (path: string) =>
      buildOrganizationAdminUrl(
        { subdomain: "acme", isPlatformOrg: false },
        path,
        env.ADMIN_URL,
        env.TENANT_BASE_DOMAIN,
      );

    expect(resolve(NotificationType.CRM_TICKET_UNASSIGNED, "ticket-1", tenantMetadata)).toEqual({
      surface: NotificationSurface.ADMIN,
      path: tenantAdminUrl("/crm/support/ticket-1"),
    });
    expect(resolve(NotificationType.CRM_MEMBER_JOINED, "user-1", tenantMetadata)).toEqual({
      surface: NotificationSurface.ADMIN,
      path: tenantAdminUrl("/crm"),
    });
    for (const billingType of [
      NotificationType.CRM_INVOICE_DUE,
      NotificationType.CRM_SUBSCRIPTION_PAST_DUE,
      NotificationType.CRM_SUBSCRIPTION_CANCELED,
    ]) {
      expect(resolve(billingType, "invoice-1", tenantMetadata)).toEqual({
        surface: NotificationSurface.ADMIN,
        path: tenantAdminUrl("/crm/billing"),
      });
    }
  });

  it("falls back to the plain relative path when no organization subdomain is known", () => {
    expect(
      resolve(NotificationType.CRM_ITEM_ASSIGNED, "task-1", {
        crmItemKind: "task",
        crmOrganizationSubdomain: null,
      }),
    ).toEqual({ surface: NotificationSurface.ADMIN, path: "/crm/tasks" });
  });

  it("branches a support ticket reply by whether the recipient is staff", () => {
    expect(resolve(NotificationType.SUPPORT_TICKET_REPLY, "ticket-1", {}, true)).toEqual({
      surface: NotificationSurface.ADMIN,
      path: "/support/ticket-1",
    });
    expect(resolve(NotificationType.SUPPORT_TICKET_REPLY, "ticket-1", {}, false)).toEqual({
      surface: NotificationSurface.WEB,
      path: "/support?ticket=ticket-1",
    });
    expect(resolve(NotificationType.SUPPORT_TICKET_RESOLVED, "ticket-2", {}, false)).toEqual({
      surface: NotificationSurface.WEB,
      path: "/support?ticket=ticket-2",
    });
  });

  it("returns null for a review request with no entityId", () => {
    expect(resolve(NotificationType.REVIEW_REQUESTED, null)).toBeNull();
  });

  it("reads an announcement's target straight from its admin-authored metadata", () => {
    expect(
      resolve(NotificationType.ANNOUNCEMENT, "announcement-1", {
        announcementTargetSurface: NotificationSurface.WEB,
        announcementTargetPath: "/events/spring-drop",
      }),
    ).toEqual({ surface: NotificationSurface.WEB, path: "/events/spring-drop" });
  });

  it("carries a null surface for an announcement's external link", () => {
    expect(
      resolve(NotificationType.ANNOUNCEMENT, "announcement-1", {
        announcementTargetSurface: null,
        announcementTargetPath: "https://forms.gle/survey",
      }),
    ).toEqual({ surface: null, path: "https://forms.gle/survey" });
  });

  it("returns null for a purely informational announcement with no call-to-action", () => {
    expect(resolve(NotificationType.ANNOUNCEMENT, "announcement-1", {})).toBeNull();
  });
});

import type { Notification } from "@outfiqe/types";
import { describe, expect, it } from "vitest";

import {
  isFullPageNavHref,
  resolveNotificationHref,
  resolveNotificationNavigation,
} from "./resolveNotificationHref";

const OWN_HANDLE = "sabinshrestha0";

const buildNotification = (overrides: Partial<Notification> = {}): Notification => ({
  id: "notif-1",
  recipientId: "user-1",
  actorId: null,
  type: "LOOK_LIKED",
  entityType: null,
  entityId: null,
  targetSurface: null,
  targetPath: null,
  organizationId: null,
  metadata: {},
  groupKey: null,
  actorCount: 1,
  isRead: false,
  readAt: null,
  createdAt: "2026-08-22T10:00:00.000Z",
  updatedAt: "2026-08-22T10:00:00.000Z",
  ...overrides,
});

describe("resolveNotificationHref for outfit builds", () => {
  it("opens the build, or My Builds when the build id is missing", () => {
    for (const type of [
      "OUTFIT_BOARD_ACTIVITY",
      "OUTFIT_READY_TO_LOCK",
      "OUTFIT_LOCKED",
      "OUTFIT_INVITED",
      "OUTFIT_SHARED",
      "OUTFIT_MADE_PUBLIC",
      "OUTFIT_ITEMS_SOLD_OUT",
      "OUTFIT_NEW_VERSION_AVAILABLE",
    ] as const) {
      expect(
        resolveNotificationHref(buildNotification({ type, entityId: "outfit-1" }), OWN_HANDLE),
      ).toBe("/builds/outfit-1");
      expect(resolveNotificationHref(buildNotification({ type }), OWN_HANDLE)).toBe("/builds");
    }
  });

  it("opens Offers for offer updates and the wallet once offer money is released", () => {
    for (const type of [
      "OUTFIT_OFFER_RECEIVED",
      "OUTFIT_OFFER_ACCEPTED",
      "OUTFIT_OFFER_DECLINED",
      "OUTFIT_OFFER_EXPIRED",
      "OUTFIT_OFFER_REFUNDED",
    ] as const) {
      expect(
        resolveNotificationHref(buildNotification({ type, entityId: "offer-1" }), OWN_HANDLE),
      ).toBe("/offers");
    }
    expect(
      resolveNotificationHref(buildNotification({ type: "OUTFIT_OFFER_RELEASED" }), OWN_HANDLE),
    ).toBe("/wallet");
  });
});

describe("resolveNotificationHref", () => {
  it("deep-links likes and comments on your own look to that drop on your profile", () => {
    const liked = buildNotification({ type: "LOOK_LIKED", entityId: "look-1" });
    expect(resolveNotificationHref(liked, OWN_HANDLE)).toBe(`/creator/${OWN_HANDLE}?look=look-1`);

    const commented = buildNotification({ type: "LOOK_COMMENTED", entityId: "look-2" });
    expect(resolveNotificationHref(commented, OWN_HANDLE)).toBe(
      `/creator/${OWN_HANDLE}?look=look-2`,
    );
  });

  it("deep-links a comment reply to the drop on the look owner's profile, not the viewer's", () => {
    const replied = buildNotification({
      type: "COMMENT_REPLIED",
      entityId: "look-3",
      metadata: { lookOwnerHandle: "munkhatiwada" },
    });
    expect(resolveNotificationHref(replied, OWN_HANDLE)).toBe("/creator/munkhatiwada?look=look-3");
  });

  it("falls back to the replier's handle for a comment reply with no stored look owner", () => {
    const replied = buildNotification({
      type: "COMMENT_REPLIED",
      entityId: "look-3",
      metadata: { actor: { id: "a1", name: "Mun", handle: "mun", avatarUrl: null } },
    });
    expect(resolveNotificationHref(replied, OWN_HANDLE)).toBe("/creator/mun?look=look-3");
  });

  it("falls back to the dashboard profile for a comment reply with no muse handle at all", () => {
    const replied = buildNotification({ type: "COMMENT_REPLIED", entityId: "look-3" });
    expect(resolveNotificationHref(replied, OWN_HANDLE)).toBe("/profile");
  });

  it("falls back to the dashboard profile when the own handle or entityId is missing", () => {
    const notification = buildNotification({ type: "LOOK_LIKED", entityId: "look-1" });
    expect(resolveNotificationHref(notification, undefined)).toBe("/profile");

    const noEntity = buildNotification({ type: "LOOK_LIKED", entityId: null });
    expect(resolveNotificationHref(noEntity, OWN_HANDLE)).toBe("/profile");
  });

  it("sends an account-approved welcome to the dashboard overview", () => {
    expect(
      resolveNotificationHref(buildNotification({ type: "ACCOUNT_APPROVED" }), OWN_HANDLE),
    ).toBe("/overview");
  });

  it("sends a request for more muse application information to the application page", () => {
    expect(
      resolveNotificationHref(
        buildNotification({ type: "MUSE_APPLICATION_MORE_INFO_REQUESTED" }),
        OWN_HANDLE,
      ),
    ).toBe("/muse/apply");
  });

  it("sends a muse invitation to the application page", () => {
    expect(
      resolveNotificationHref(buildNotification({ type: "MUSE_APPLICATION_INVITED" }), OWN_HANDLE),
    ).toBe("/muse/apply");
  });

  it("sends a muse eligibility notice to the application page", () => {
    expect(
      resolveNotificationHref(buildNotification({ type: "MUSE_ELIGIBILITY_REACHED" }), OWN_HANDLE),
    ).toBe("/muse/apply");
  });

  it("routes a new follower who is a muse to their muse profile", () => {
    const notification = buildNotification({
      type: "NEW_FOLLOWER",
      metadata: {
        recentActors: [
          { id: "a1", name: "Jane", handle: "jane", avatarUrl: null, isCreator: true },
        ],
      },
    });
    expect(resolveNotificationHref(notification, OWN_HANDLE)).toBe("/creator/jane");
  });

  it("routes a new follower who owns a brand to that brand's page", () => {
    const notification = buildNotification({
      type: "NEW_FOLLOWER",
      metadata: {
        recentActors: [
          {
            id: "a1",
            name: "John Rai",
            handle: "johnrai",
            avatarUrl: null,
            isCreator: false,
            brandId: "brand-7",
          },
        ],
      },
    });
    expect(resolveNotificationHref(notification, OWN_HANDLE)).toBe("/brand/brand-7");
  });

  it("routes a new brand follower who is a muse to their muse profile", () => {
    const notification = buildNotification({
      type: "NEW_BRAND_FOLLOWER",
      metadata: {
        recentActors: [
          { id: "a1", name: "Anjesh", handle: "anjeshghimire", avatarUrl: null, isCreator: true },
        ],
      },
    });
    expect(resolveNotificationHref(notification, OWN_HANDLE)).toBe("/creator/anjeshghimire");
  });

  it("falls back to the dashboard profile for a follower with no muse profile or brand", () => {
    const notification = buildNotification({
      type: "NEW_FOLLOWER",
      metadata: {
        recentActors: [
          {
            id: "a1",
            name: "Shopper",
            handle: "shopper",
            avatarUrl: null,
            isCreator: false,
            brandId: null,
          },
        ],
      },
    });
    expect(resolveNotificationHref(notification, OWN_HANDLE)).toBe("/profile");
  });

  it("falls back to the dashboard profile for a new follower with no denormalized actor", () => {
    const notification = buildNotification({ type: "NEW_FOLLOWER", metadata: {} });
    expect(resolveNotificationHref(notification, OWN_HANDLE)).toBe("/profile");
  });

  it("deep-links an approved tag to that look, and a declined one to its edit view", () => {
    expect(
      resolveNotificationHref(
        buildNotification({ type: "PRODUCT_TAG_APPROVED", entityId: "look-9" }),
        OWN_HANDLE,
      ),
    ).toBe(`/creator/${OWN_HANDLE}?look=look-9`);

    for (const type of ["PRODUCT_TAG_REJECTED", "PRODUCT_TAG_REVOKED"] as const) {
      const notification = buildNotification({ type, entityId: "look-9" });
      expect(resolveNotificationHref(notification, OWN_HANDLE)).toBe(
        `/creator/${OWN_HANDLE}?edit=look-9`,
      );
    }
    for (const type of ["PRODUCT_TAG_SUBMITTED", "PRODUCT_TAG_REVIEW_REMINDER"] as const) {
      expect(resolveNotificationHref(buildNotification({ type }), OWN_HANDLE)).toBe("/tag-reviews");
    }
  });

  it("routes gamification types to their dashboard pages", () => {
    expect(
      resolveNotificationHref(buildNotification({ type: "ACHIEVEMENT_UNLOCKED" }), OWN_HANDLE),
    ).toBe("/badges");
    expect(resolveNotificationHref(buildNotification({ type: "LEVEL_UP" }), OWN_HANDLE)).toBe(
      "/progress",
    );
    expect(
      resolveNotificationHref(buildNotification({ type: "COMMISSION_EARNED" }), OWN_HANDLE),
    ).toBe("/earnings");
  });

  it("routes business types to their dashboard pages", () => {
    expect(resolveNotificationHref(buildNotification({ type: "NEW_ORDER" }), OWN_HANDLE)).toBe(
      "/manage-orders",
    );
    expect(
      resolveNotificationHref(buildNotification({ type: "NEW_BRAND_FOLLOWER" }), OWN_HANDLE),
    ).toBe("/profile");
  });

  it("routes an order status change to that order's detail page", () => {
    const notification = buildNotification({ type: "ORDER_STATUS_CHANGED", entityId: "order-9" });
    expect(resolveNotificationHref(notification, OWN_HANDLE)).toBe("/orders/order-9");
  });

  it("falls back to the orders list when no entityId is present", () => {
    const notification = buildNotification({ type: "ORDER_STATUS_CHANGED", entityId: null });
    expect(resolveNotificationHref(notification, OWN_HANDLE)).toBe("/orders");
  });

  it("routes staff-only types into the admin app", () => {
    expect(
      resolveNotificationHref(
        buildNotification({ type: "BRAND_APPLICATION_SUBMITTED" }),
        OWN_HANDLE,
      ),
    ).toBe("/admin/platform/brand-applications");

    expect(
      resolveNotificationHref(
        buildNotification({ type: "SUPPORT_TICKET_CREATED", entityId: "ticket-9" }),
        OWN_HANDLE,
      ),
    ).toBe("/admin/support/ticket-9");

    expect(
      resolveNotificationHref(
        buildNotification({ type: "SUPPORT_TICKET_ASSIGNED", entityId: null }),
        OWN_HANDLE,
      ),
    ).toBe("/admin/support");
  });

  it("routes a CRM assignment into the admin app by item kind", () => {
    expect(
      resolveNotificationHref(
        buildNotification({ type: "CRM_ITEM_ASSIGNED", metadata: { crmItemKind: "task" } }),
        OWN_HANDLE,
      ),
    ).toBe("/admin/crm/tasks");

    expect(
      resolveNotificationHref(
        buildNotification({ type: "CRM_ITEM_ASSIGNED", metadata: { crmItemKind: "ticket" } }),
        OWN_HANDLE,
      ),
    ).toBe("/admin/crm/support");

    expect(
      resolveNotificationHref(
        buildNotification({
          type: "CRM_ITEM_ASSIGNED",
          entityId: "ticket-1",
          metadata: { crmItemKind: "ticket" },
        }),
        OWN_HANDLE,
      ),
    ).toBe("/admin/crm/support/ticket-1");
  });

  it("routes coupon alerts into the admin app", () => {
    expect(
      resolveNotificationHref(
        buildNotification({
          type: "COUPON_APPROVAL_REQUESTED",
          metadata: { couponCode: "SAVE10" },
        }),
        OWN_HANDLE,
      ),
    ).toBe("/admin/coupons");

    expect(
      resolveNotificationHref(buildNotification({ type: "COUPON_BUDGET_ALERT" }), OWN_HANDLE),
    ).toBe("/admin/coupons");

    expect(
      resolveNotificationHref(buildNotification({ type: "LOGISTICS_STAFF_ALERT" }), OWN_HANDLE),
    ).toBe("/admin/logistics/alerts");

    expect(
      resolveNotificationHref(buildNotification({ type: "LOGISTICS_BRAND_NOTICE" }), OWN_HANDLE),
    ).toBe("/manage-orders");

    expect(
      resolveNotificationHref(buildNotification({ type: "BRAND_STAFF_CHANGED" }), OWN_HANDLE),
    ).toBe("/admin/brand/staff");

    expect(
      resolveNotificationHref(buildNotification({ type: "BRAND_STAFF_PRICE_DROP" }), OWN_HANDLE),
    ).toBe("/products");

    expect(
      resolveNotificationHref(
        buildNotification({ type: "ORDER_DELIVERY_LATE", entityId: "order-9" }),
        OWN_HANDLE,
      ),
    ).toBe("/orders/order-9");

    expect(
      resolveNotificationHref(
        buildNotification({ type: "COUPON_REDEMPTION_FLAGGED", entityId: "order-4" }),
        OWN_HANDLE,
      ),
    ).toBe("/admin/orders/order-4");
  });

  it("routes a new product review to the brand's product dashboard", () => {
    expect(
      resolveNotificationHref(buildNotification({ type: "PRODUCT_REVIEWED" }), OWN_HANDLE),
    ).toBe("/products");
  });

  it("deep-links a review request straight to the product's review section", () => {
    const notification = buildNotification({ type: "REVIEW_REQUESTED", entityId: "product-1" });
    expect(resolveNotificationHref(notification, OWN_HANDLE)).toBe(
      "/product/product-1?review=write#reviews",
    );
  });

  it("falls back to null for a review request with no entityId", () => {
    const notification = buildNotification({ type: "REVIEW_REQUESTED", entityId: null });
    expect(resolveNotificationHref(notification, OWN_HANDLE)).toBeNull();
  });

  it("routes withdrawal request updates to the wallet", () => {
    expect(
      resolveNotificationHref(buildNotification({ type: "WITHDRAW_REQUEST_APPROVED" }), OWN_HANDLE),
    ).toBe("/wallet");
    expect(
      resolveNotificationHref(buildNotification({ type: "WITHDRAW_REQUEST_REJECTED" }), OWN_HANDLE),
    ).toBe("/wallet");
    expect(
      resolveNotificationHref(buildNotification({ type: "WITHDRAW_REQUEST_PAID" }), OWN_HANDLE),
    ).toBe("/wallet");
  });

  it("deep-links a new message to its conversation", () => {
    const notification = buildNotification({ type: "NEW_MESSAGE", entityId: "conversation-1" });
    expect(resolveNotificationHref(notification, OWN_HANDLE)).toBe("/messages/conversation-1");
  });

  it("falls back to the messages list when a new-message notification has no entityId", () => {
    const notification = buildNotification({ type: "NEW_MESSAGE", entityId: null });
    expect(resolveNotificationHref(notification, OWN_HANDLE)).toBe("/messages");
  });

  it("sends a customer's support ticket reply or resolution to the customer support page", () => {
    const replied = buildNotification({ type: "SUPPORT_TICKET_REPLY", entityId: "ticket-1" });
    expect(resolveNotificationHref(replied, OWN_HANDLE)).toBe("/support?ticket=ticket-1");

    const resolved = buildNotification({ type: "SUPPORT_TICKET_RESOLVED", entityId: null });
    expect(resolveNotificationHref(resolved, OWN_HANDLE)).toBe("/support");
  });

  it("sends an admin's support ticket reply or resolution to the admin ticket view", () => {
    const replied = buildNotification({ type: "SUPPORT_TICKET_REPLY", entityId: "ticket-1" });
    expect(resolveNotificationHref(replied, OWN_HANDLE, true)).toBe("/admin/support/ticket-1");

    const resolved = buildNotification({ type: "SUPPORT_TICKET_RESOLVED", entityId: null });
    expect(resolveNotificationHref(resolved, OWN_HANDLE, true)).toBe("/admin/support");
  });
});

describe("resolveNotificationNavigation", () => {
  it("uses the server-authored target path for a web-surface notification (client nav)", () => {
    const notification = buildNotification({
      type: "NEW_MESSAGE",
      targetSurface: "WEB",
      targetPath: "/messages/conversation-1",
    });
    expect(resolveNotificationNavigation(notification, OWN_HANDLE, true)).toEqual({
      href: "/messages/conversation-1",
      fullPage: false,
      external: false,
    });
  });

  it("prefixes an admin-surface target with the admin origin and forces a full page nav", () => {
    const notification = buildNotification({
      type: "BRAND_APPLICATION_SUBMITTED",
      targetSurface: "ADMIN",
      targetPath: "/platform/brand-applications",
    });
    expect(resolveNotificationNavigation(notification, OWN_HANDLE, true)).toEqual({
      href: "/admin/platform/brand-applications",
      fullPage: true,
      external: false,
    });
  });

  it("falls back to the legacy type resolver when no target path is stored", () => {
    const legacy = buildNotification({ type: "ACHIEVEMENT_UNLOCKED" });
    expect(resolveNotificationNavigation(legacy, OWN_HANDLE, false)).toEqual({
      href: "/badges",
      fullPage: false,
      external: false,
    });

    const staffLegacy = buildNotification({
      type: "SUPPORT_TICKET_CREATED",
      entityId: "ticket-1",
    });
    expect(resolveNotificationNavigation(staffLegacy, OWN_HANDLE, true)).toEqual({
      href: "/admin/support/ticket-1",
      fullPage: true,
      external: false,
    });
  });

  it("returns null when neither a target path nor a legacy route resolves", () => {
    const notification = buildNotification({ type: "REVIEW_REQUESTED", entityId: null });
    expect(resolveNotificationNavigation(notification, OWN_HANDLE, false)).toBeNull();
  });

  it("ignores a stale stored follower target and recomputes from current logic", () => {
    const staleBrandFollow = buildNotification({
      type: "NEW_FOLLOWER",
      targetSurface: "WEB",
      targetPath: "/creator/johnrai",
      metadata: {
        recentActors: [{ id: "b1", name: "John Rai", handle: "johnrai", avatarUrl: null }],
      },
    });
    expect(resolveNotificationNavigation(staleBrandFollow, OWN_HANDLE, false)).toEqual({
      href: "/profile",
      fullPage: false,
      external: false,
    });

    const creatorFollow = buildNotification({
      type: "NEW_FOLLOWER",
      targetSurface: "WEB",
      targetPath: "/profile",
      metadata: {
        recentActors: [
          { id: "c1", name: "Jane", handle: "jane", avatarUrl: null, isCreator: true },
        ],
      },
    });
    expect(resolveNotificationNavigation(creatorFollow, OWN_HANDLE, false)).toEqual({
      href: "/creator/jane",
      fullPage: false,
      external: false,
    });

    const staleBrandFollowerOfBrand = buildNotification({
      type: "NEW_BRAND_FOLLOWER",
      targetSurface: "WEB",
      targetPath: "/profile",
      metadata: {
        recentActors: [
          {
            id: "c2",
            name: "Anjesh",
            handle: "anjeshghimire",
            avatarUrl: null,
            isCreator: true,
          },
        ],
      },
    });
    expect(resolveNotificationNavigation(staleBrandFollowerOfBrand, OWN_HANDLE, false)).toEqual({
      href: "/creator/anjeshghimire",
      fullPage: false,
      external: false,
    });
  });

  it("ignores a stale stored comment-reply target and recomputes from current logic", () => {
    const staleReply = buildNotification({
      type: "COMMENT_REPLIED",
      entityId: "look-3",
      targetSurface: "WEB",
      targetPath: "/profile",
      metadata: { lookOwnerHandle: "mun" },
    });
    expect(resolveNotificationNavigation(staleReply, OWN_HANDLE, false)).toEqual({
      href: "/creator/mun?look=look-3",
      fullPage: false,
      external: false,
    });
  });

  it("opens an announcement's internal target path in-app", () => {
    const notification = buildNotification({
      type: "ANNOUNCEMENT",
      targetSurface: "WEB",
      targetPath: "/events/spring-drop",
    });
    expect(resolveNotificationNavigation(notification, OWN_HANDLE, false)).toEqual({
      href: "/events/spring-drop",
      fullPage: false,
      external: false,
    });
  });

  it("flags an announcement's external link for a new-tab open, even with no targetSurface", () => {
    const notification = buildNotification({
      type: "ANNOUNCEMENT",
      targetSurface: null,
      targetPath: "https://forms.gle/survey",
    });
    expect(resolveNotificationNavigation(notification, OWN_HANDLE, false)).toEqual({
      href: "https://forms.gle/survey",
      fullPage: false,
      external: true,
    });
  });

  it("returns null for an announcement whose expiresAt has already passed", () => {
    const notification = buildNotification({
      type: "ANNOUNCEMENT",
      targetSurface: "WEB",
      targetPath: "/events/spring-drop",
      metadata: { announcementExpiresAt: "2020-01-01T00:00:00.000Z" },
    });
    expect(resolveNotificationNavigation(notification, OWN_HANDLE, false)).toBeNull();
  });

  it("still resolves an announcement whose expiresAt is in the future", () => {
    const farFuture = new Date(Date.now() + 1000 * 60 * 60 * 24 * 365).toISOString();
    const notification = buildNotification({
      type: "ANNOUNCEMENT",
      targetSurface: "WEB",
      targetPath: "/events/spring-drop",
      metadata: { announcementExpiresAt: farFuture },
    });
    expect(resolveNotificationNavigation(notification, OWN_HANDLE, false)).toEqual({
      href: "/events/spring-drop",
      fullPage: false,
      external: false,
    });
  });
});

describe("isFullPageNavHref", () => {
  it("flags cross-origin and admin-app hrefs for a full page navigation", () => {
    expect(isFullPageNavHref("https://admin.outfiqe.com/support/ticket-1")).toBe(true);
    expect(isFullPageNavHref("/admin/coupons")).toBe(true);
    expect(isFullPageNavHref("/admin")).toBe(true);
  });

  it("leaves in-app router paths for a client-side navigation", () => {
    expect(isFullPageNavHref("/profile")).toBe(false);
    expect(isFullPageNavHref("/orders/order-9")).toBe(false);
    expect(isFullPageNavHref("/support?ticket=ticket-1")).toBe(false);
  });
});

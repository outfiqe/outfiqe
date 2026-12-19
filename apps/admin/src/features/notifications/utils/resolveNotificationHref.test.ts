import type { Notification } from "@outfiqe/types";
import { describe, expect, it } from "vitest";

import { resolveNotificationHref } from "./resolveNotificationHref";

const buildNotification = (overrides: Partial<Notification> = {}): Notification => ({
  id: "notif-1",
  recipientId: "admin-1",
  actorId: null,
  type: "BRAND_APPLICATION_SUBMITTED",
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

describe("resolveNotificationHref", () => {
  it("routes a new brand application to the brand applications page", () => {
    expect(
      resolveNotificationHref(buildNotification({ type: "BRAND_APPLICATION_SUBMITTED" })),
    ).toEqual({ to: "/platform/brand-applications" });
  });

  it("has no admin page for the muse eligibility notice", () => {
    expect(
      resolveNotificationHref(buildNotification({ type: "MUSE_ELIGIBILITY_REACHED" })),
    ).toBeNull();
  });

  it("deep-links support ticket events to the ticket route with its params", () => {
    const created = buildNotification({ type: "SUPPORT_TICKET_CREATED", entityId: "ticket-1" });
    expect(resolveNotificationHref(created)).toEqual({
      to: "/support/$ticketId",
      params: { ticketId: "ticket-1" },
    });

    const assigned = buildNotification({ type: "SUPPORT_TICKET_ASSIGNED", entityId: null });
    expect(resolveNotificationHref(assigned)).toEqual({ to: "/support" });

    const replied = buildNotification({ type: "SUPPORT_TICKET_REPLY", entityId: "ticket-2" });
    expect(resolveNotificationHref(replied)).toEqual({
      to: "/support/$ticketId",
      params: { ticketId: "ticket-2" },
    });
  });

  it("deep-links a resolved support ticket to its thread so the admin can reopen it", () => {
    expect(
      resolveNotificationHref(
        buildNotification({ type: "SUPPORT_TICKET_RESOLVED", entityId: "ticket-3" }),
      ),
    ).toEqual({ to: "/support/$ticketId", params: { ticketId: "ticket-3" } });
  });

  it("routes delivery alerts to the alerts page and leaves shopper and brand notices alone", () => {
    expect(resolveNotificationHref(buildNotification({ type: "LOGISTICS_STAFF_ALERT" }))).toEqual({
      to: "/logistics/alerts",
    });
    expect(resolveNotificationHref(buildNotification({ type: "LOGISTICS_BRAND_NOTICE" }))).toBe(
      null,
    );
    expect(resolveNotificationHref(buildNotification({ type: "ORDER_DELIVERY_LATE" }))).toBe(null);
  });

  it("sends staff changes to the Staff page and leaves staff price drops to the web app", () => {
    expect(resolveNotificationHref(buildNotification({ type: "BRAND_STAFF_CHANGED" }))).toEqual({
      to: "/brand/staff",
    });
    expect(resolveNotificationHref(buildNotification({ type: "BRAND_STAFF_PRICE_DROP" }))).toBe(
      null,
    );
  });

  it("routes coupon alerts to the coupons page, and a flagged redemption to its order", () => {
    expect(
      resolveNotificationHref(buildNotification({ type: "COUPON_APPROVAL_REQUESTED" })),
    ).toEqual({ to: "/coupons" });
    expect(resolveNotificationHref(buildNotification({ type: "COUPON_BUDGET_ALERT" }))).toEqual({
      to: "/coupons",
    });
    expect(
      resolveNotificationHref(
        buildNotification({ type: "COUPON_REDEMPTION_FLAGGED", entityId: "order-7" }),
      ),
    ).toEqual({ to: "/orders/$orderId", params: { orderId: "order-7" } });
  });

  it("opens the exact CRM ticket that was assigned", () => {
    const notification = buildNotification({
      type: "CRM_ITEM_ASSIGNED",
      entityId: "ticket-1",
      metadata: { crmItemKind: "ticket", crmItemTitle: "Billing question" },
    });
    expect(resolveNotificationHref(notification)).toEqual({
      to: "/crm/support/$ticketId",
      params: { ticketId: "ticket-1" },
    });
  });

  it("falls back to the CRM support list when the ticket id is missing", () => {
    const notification = buildNotification({
      type: "CRM_ITEM_ASSIGNED",
      metadata: { crmItemKind: "ticket" },
    });
    expect(resolveNotificationHref(notification)).toEqual({ to: "/crm/support" });
  });

  it("opens the exact ticket that has no one on it", () => {
    const notification = buildNotification({ type: "CRM_TICKET_UNASSIGNED", entityId: "ticket-2" });
    expect(resolveNotificationHref(notification)).toEqual({
      to: "/crm/support/$ticketId",
      params: { ticketId: "ticket-2" },
    });
  });

  it("sends billing notices to billing and new members to the CRM home", () => {
    expect(resolveNotificationHref(buildNotification({ type: "CRM_INVOICE_DUE" }))).toEqual({
      to: "/crm/billing",
    });
    expect(resolveNotificationHref(buildNotification({ type: "CRM_MEMBER_JOINED" }))).toEqual({
      to: "/crm",
    });
  });

  it("routes a CRM task assignment to the CRM tasks tab", () => {
    const notification = buildNotification({
      type: "CRM_ITEM_ASSIGNED",
      metadata: { crmItemKind: "task", crmItemTitle: "Follow up with partner" },
    });
    expect(resolveNotificationHref(notification)).toEqual({ to: "/crm/tasks" });
  });

  it("returns null for customer/creator-facing types that never reach admin", () => {
    expect(resolveNotificationHref(buildNotification({ type: "LOOK_LIKED" }))).toBeNull();
    expect(resolveNotificationHref(buildNotification({ type: "NEW_FOLLOWER" }))).toBeNull();
    expect(resolveNotificationHref(buildNotification({ type: "COMMISSION_EARNED" }))).toBeNull();
    expect(resolveNotificationHref(buildNotification({ type: "NEW_ORDER" }))).toBeNull();
    expect(resolveNotificationHref(buildNotification({ type: "ORDER_STATUS_CHANGED" }))).toBeNull();
    expect(
      resolveNotificationHref(buildNotification({ type: "WITHDRAW_REQUEST_APPROVED" })),
    ).toBeNull();
    expect(resolveNotificationHref(buildNotification({ type: "NEW_MESSAGE" }))).toBeNull();
  });
});

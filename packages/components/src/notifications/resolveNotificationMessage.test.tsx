import type { Notification } from "@outfiqe/types";
import { describe, expect, it } from "vitest";

import { resolveNotificationMessage } from "./resolveNotificationMessage";

const buildNotification = (overrides: Partial<Notification> = {}): Notification => ({
  id: "notif-1",
  recipientId: "user-1",
  actorId: null,
  type: "COUPON_APPROVAL_REQUESTED",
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
  createdAt: "2026-09-08T10:00:00.000Z",
  updatedAt: "2026-09-08T10:00:00.000Z",
  ...overrides,
});

describe("resolveNotificationMessage for outfit builds", () => {
  const sita = { id: "user-2", name: "Sita", handle: "sita", avatarUrl: null };

  it("names the build, or calls it an outfit build when it has no title", () => {
    expect(
      resolveNotificationMessage(
        buildNotification({
          type: "OUTFIT_INVITED",
          metadata: { actor: sita, outfitTitle: "Dashain look" },
        }),
      ),
    ).toBe('Sita invited you to build "Dashain look"');
    expect(
      resolveNotificationMessage(
        buildNotification({ type: "OUTFIT_SHARED", metadata: { actor: sita } }),
      ),
    ).toBe("Sita shared an outfit build with you");
  });

  it("groups board changes by the people who made them", () => {
    expect(
      resolveNotificationMessage(
        buildNotification({
          type: "OUTFIT_BOARD_ACTIVITY",
          actorCount: 2,
          metadata: {
            outfitTitle: "Dashain look",
            recentActors: [sita, { id: "user-3", name: "Ram", handle: "ram", avatarUrl: null }],
          },
        }),
      ),
    ).toBe('Sita and Ram changed "Dashain look"');
  });

  it("describes ready to lock, locked and public", () => {
    const withTitle = { outfitTitle: "Dashain look", actor: sita };
    expect(
      resolveNotificationMessage(
        buildNotification({ type: "OUTFIT_READY_TO_LOCK", metadata: withTitle }),
      ),
    ).toBe(`Everyone's happy with "Dashain look". It's ready to lock`);
    expect(
      resolveNotificationMessage(buildNotification({ type: "OUTFIT_LOCKED", metadata: withTitle })),
    ).toBe('Sita locked "Dashain look"');
    expect(
      resolveNotificationMessage(
        buildNotification({ type: "OUTFIT_MADE_PUBLIC", metadata: withTitle }),
      ),
    ).toBe('"Dashain look" is now public');
  });

  it("names the brand, amount and build on an offer, with fallbacks", () => {
    expect(
      resolveNotificationMessage(
        buildNotification({
          type: "OUTFIT_OFFER_RECEIVED",
          metadata: { brandName: "Kastha", offerAmount: 12500, outfitTitle: "Dashain look" },
        }),
      ),
    ).toBe('Kastha offered you Rs. 12,500 to drop "Dashain look"');
    expect(resolveNotificationMessage(buildNotification({ type: "OUTFIT_OFFER_RELEASED" }))).toBe(
      "Your money for an outfit build is ready to withdraw",
    );
    expect(resolveNotificationMessage(buildNotification({ type: "OUTFIT_OFFER_EXPIRED" }))).toBe(
      "The offer on an outfit build ran out of time",
    );
  });

  it("says a newer version of a dropped build is ready", () => {
    expect(
      resolveNotificationMessage(
        buildNotification({
          type: "OUTFIT_NEW_VERSION_AVAILABLE",
          metadata: { outfitTitle: "Dashain look" },
        }),
      ),
    ).toBe('A new version of "Dashain look" is ready to drop as a look');
  });

  it("names the sold-out item, or counts them when several sold out together", () => {
    expect(
      resolveNotificationMessage(
        buildNotification({
          type: "OUTFIT_ITEMS_SOLD_OUT",
          metadata: {
            outfitTitle: "Dashain look",
            productName: "Maroon Kurta",
            soldOutItemCount: 1,
          },
        }),
      ),
    ).toBe('Maroon Kurta in "Dashain look" sold out. Swap to lock');
    expect(
      resolveNotificationMessage(
        buildNotification({
          type: "OUTFIT_ITEMS_SOLD_OUT",
          metadata: {
            outfitTitle: "Dashain look",
            productName: "Maroon Kurta",
            soldOutItemCount: 3,
          },
        }),
      ),
    ).toBe('3 items in "Dashain look" sold out. Swap to lock');
  });
});

describe("resolveNotificationMessage", () => {
  it("welcomes a newly approved muse", () => {
    const message = resolveNotificationMessage(
      buildNotification({ type: "ACCOUNT_APPROVED", metadata: { approvedAccountKind: "creator" } }),
    );
    expect(message).toBe(
      "Welcome to Outfiqe! You're now an approved muse. Drop your first look and tag the pieces you're wearing.",
    );
  });

  it("welcomes a new brand by name", () => {
    const message = resolveNotificationMessage(
      buildNotification({
        type: "ACCOUNT_APPROVED",
        metadata: { approvedAccountKind: "brand", brandName: "Meridian" },
      }),
    );
    expect(message).toBe(
      "Welcome to Outfiqe! Meridian is set up. Add your first products to start selling.",
    );
  });

  it("welcomes a new brand generically when its name is missing", () => {
    const message = resolveNotificationMessage(
      buildNotification({ type: "ACCOUNT_APPROVED", metadata: { approvedAccountKind: "brand" } }),
    );
    expect(message).toContain("Your brand is set up.");
  });

  it("tells an applicant the team has a question about their muse application", () => {
    const message = resolveNotificationMessage(
      buildNotification({ type: "MUSE_APPLICATION_MORE_INFO_REQUESTED" }),
    );
    expect(message).toBe("We have a question about your muse application. Open it to reply");
  });

  it("invites a member to apply as a muse", () => {
    const message = resolveNotificationMessage(
      buildNotification({ type: "MUSE_APPLICATION_INVITED" }),
    );
    expect(message).toBe("You're invited to apply as a muse. Open the application to get started");
  });

  it("tells a member they can now apply as a muse", () => {
    const message = resolveNotificationMessage(
      buildNotification({ type: "MUSE_ELIGIBILITY_REACHED" }),
    );
    expect(message).toBe(
      "You can now apply to become a muse. Tag the pieces you wear and earn when people buy them",
    );
  });

  it("names the coupon awaiting approval", () => {
    const message = resolveNotificationMessage(
      buildNotification({ type: "COUPON_APPROVAL_REQUESTED", metadata: { couponCode: "SAVE10" } }),
    );
    expect(message).toBe("SAVE10 is waiting on your approval");
  });

  it("falls back to a generic subject when the coupon code is missing", () => {
    const message = resolveNotificationMessage(
      buildNotification({ type: "COUPON_APPROVAL_REQUESTED" }),
    );
    expect(message).toBe("A coupon is waiting on your approval");
  });

  it("reports the budget threshold when known", () => {
    const message = resolveNotificationMessage(
      buildNotification({
        type: "COUPON_BUDGET_ALERT",
        metadata: { couponCode: "SUMMER", thresholdPercent: 80 },
      }),
    );
    expect(message).toBe("SUMMER has used 80% of its budget");
  });

  it("summarises a flagged coupon redemption", () => {
    const message = resolveNotificationMessage(
      buildNotification({ type: "COUPON_REDEMPTION_FLAGGED" }),
    );
    expect(message).toBe("A coupon redemption was flagged for review");
  });

  it("shows the admin-authored title for an announcement", () => {
    const message = resolveNotificationMessage(
      buildNotification({
        type: "ANNOUNCEMENT",
        metadata: { announcementTitle: "Livestream tomorrow" },
      }),
    );
    expect(message).toBe("Livestream tomorrow");
  });

  it("falls back to a generic label when an announcement has no title", () => {
    const message = resolveNotificationMessage(buildNotification({ type: "ANNOUNCEMENT" }));
    expect(message).toBe("New announcement");
  });

  it("names the ticket that has no one assigned", () => {
    expect(
      resolveNotificationMessage(
        buildNotification({
          type: "CRM_TICKET_UNASSIGNED",
          metadata: { crmItemTitle: "Wrong size sent" },
        }),
      ),
    ).toBe('New ticket needs someone: "Wrong size sent"');
    expect(resolveNotificationMessage(buildNotification({ type: "CRM_TICKET_UNASSIGNED" }))).toBe(
      "A new ticket needs someone to look after it",
    );
  });

  it("says who joined which team", () => {
    expect(
      resolveNotificationMessage(
        buildNotification({
          type: "CRM_MEMBER_JOINED",
          metadata: { crmMemberName: "Sita", crmOrganizationName: "Acme" },
        }),
      ),
    ).toBe("Sita joined Acme");
    expect(resolveNotificationMessage(buildNotification({ type: "CRM_MEMBER_JOINED" }))).toBe(
      "Someone joined your team",
    );
  });

  it("describes each billing problem", () => {
    expect(
      resolveNotificationMessage(
        buildNotification({ type: "CRM_INVOICE_DUE", metadata: { crmInvoiceAmount: 2700 } }),
      ),
    ).toBe("Your subscription renewal of Rs. 2,700 is due");
    expect(resolveNotificationMessage(buildNotification({ type: "CRM_INVOICE_DUE" }))).toBe(
      "Your subscription renewal is due",
    );
    expect(
      resolveNotificationMessage(buildNotification({ type: "CRM_SUBSCRIPTION_PAST_DUE" })),
    ).toBe("Your CRM payment is overdue. Pay now to keep your sales board, tickets and reports");
    expect(
      resolveNotificationMessage(buildNotification({ type: "CRM_SUBSCRIPTION_CANCELED" })),
    ).toBe("Your CRM plan ended because it wasn't renewed");
  });
});

describe("resolveNotificationMessage for order updates", () => {
  it("describes the delivery stage when there is one, and the order status otherwise", () => {
    expect(
      resolveNotificationMessage(
        buildNotification({
          type: "ORDER_STATUS_CHANGED",
          metadata: { status: "SHIPPED", trackingStage: "OUT_FOR_DELIVERY" },
        }),
      ),
    ).toBe("Your order is out for delivery");
    expect(
      resolveNotificationMessage(
        buildNotification({ type: "ORDER_STATUS_CHANGED", metadata: { status: "SHIPPED" } }),
      ),
    ).toBe("Your order was shipped");
  });
});

describe("resolveNotificationMessage for order notifications naming the order", () => {
  it("names the order in a status update, and still reads well without a reference", () => {
    expect(
      resolveNotificationMessage(
        buildNotification({
          type: "ORDER_STATUS_CHANGED",
          metadata: { status: "SHIPPED", orderReference: "#A5E730AF" },
        }),
      ),
    ).toBe("Order #A5E730AF was shipped");
    expect(
      resolveNotificationMessage(
        buildNotification({
          type: "ORDER_STATUS_CHANGED",
          metadata: {
            status: "SHIPPED",
            trackingStage: "PACKED",
            orderReference: "#A5E730AF",
          },
        }),
      ),
    ).toBe("Order #A5E730AF is packed");
    expect(
      resolveNotificationMessage(
        buildNotification({
          type: "ORDER_STATUS_CHANGED",
          metadata: {
            status: "SHIPPED",
            trackingStage: "COLLECTING_ITEMS",
            orderReference: "#A5E730AF",
          },
        }),
      ),
    ).toBe("We're collecting your items from the brand (order #A5E730AF)");
  });

  it("names the order a refund-details request is about", () => {
    expect(
      resolveNotificationMessage(
        buildNotification({
          type: "ORDER_REFUND_DETAILS_NEEDED",
          metadata: { amount: 850, orderReference: "#4C9B4DF8" },
        }),
      ),
    ).toBe("Tell us where to send your Rs. 850 refund for order #4C9B4DF8");
    expect(
      resolveNotificationMessage(
        buildNotification({
          type: "ORDER_REFUND_DETAILS_NEEDED",
          metadata: { amount: 850, orderReference: "#4C9B4DF8", productName: "Linen Shirt" },
        }),
      ),
    ).toBe("Tell us where to send your Rs. 850 refund for Linen Shirt (order #4C9B4DF8)");
    expect(
      resolveNotificationMessage(
        buildNotification({ type: "ORDER_REFUND_DETAILS_NEEDED", metadata: { amount: 850 } }),
      ),
    ).toBe("Tell us where to send your Rs. 850 refund for your order");
  });

  it("says nothing is left to pay when a cash on delivery refund empties the order", () => {
    expect(
      resolveNotificationMessage(
        buildNotification({
          type: "ORDER_REFUND_ISSUED",
          metadata: {
            amount: 4210,
            method: "CASH_NOT_COLLECTED",
            emptiesOrder: true,
            orderReference: "#28A55BF3",
          },
        }),
      ),
    ).toBe("Order #28A55BF3 was cancelled — nothing to pay");
  });

  it("still tells a cash on delivery shopper how much less they pay when items remain", () => {
    expect(
      resolveNotificationMessage(
        buildNotification({
          type: "ORDER_REFUND_ISSUED",
          metadata: {
            amount: 600,
            method: "CASH_NOT_COLLECTED",
            emptiesOrder: false,
            orderReference: "#28A55BF3",
          },
        }),
      ),
    ).toBe("You'll pay Rs. 600 less on delivery of order #28A55BF3");
    expect(
      resolveNotificationMessage(
        buildNotification({
          type: "ORDER_REFUND_ISSUED",
          metadata: { amount: 600, method: "CASH_NOT_COLLECTED" },
        }),
      ),
    ).toBe("You'll pay Rs. 600 less on delivery of your order");
  });

  it("names the order for a refund paid back", () => {
    expect(
      resolveNotificationMessage(
        buildNotification({
          type: "ORDER_REFUND_ISSUED",
          metadata: { amount: 850, method: "GATEWAY", orderReference: "#4C9B4DF8" },
        }),
      ),
    ).toBe("We've refunded Rs. 850 on order #4C9B4DF8");
  });
});

describe("resolveNotificationMessage for delivery alerts", () => {
  it("names the alert for staff, with a fallback", () => {
    expect(
      resolveNotificationMessage(
        buildNotification({
          type: "LOGISTICS_STAFF_ALERT",
          metadata: { logisticsAlertType: "PARTNER_NOT_COLLECTED" },
        }),
      ),
    ).toBe("The delivery partner hasn't collected a parcel");
    expect(resolveNotificationMessage(buildNotification({ type: "LOGISTICS_STAFF_ALERT" }))).toBe(
      "A delivery needs attention",
    );
  });

  it("asks the brand to mark a bag ready and says sorry to a late customer", () => {
    expect(resolveNotificationMessage(buildNotification({ type: "LOGISTICS_BRAND_NOTICE" }))).toBe(
      "An order is waiting for you to mark its bag ready for pickup",
    );
    expect(resolveNotificationMessage(buildNotification({ type: "ORDER_DELIVERY_LATE" }))).toBe(
      "Sorry, your order is running late. We're on it and will keep you posted",
    );
  });

  it("tells the owner who changed which staff member's access", () => {
    expect(
      resolveNotificationMessage(
        buildNotification({
          type: "BRAND_STAFF_CHANGED",
          metadata: {
            actor: { id: "a1", name: "Bikash", handle: "bikash", avatarUrl: null },
            crmMemberName: "Asha",
            brandStaffChange: "DEACTIVATED",
          },
        }),
      ),
    ).toBe("Bikash deactivated Asha's staff access");
    expect(resolveNotificationMessage(buildNotification({ type: "BRAND_STAFF_CHANGED" }))).toBe(
      "A change was made to your brand's staff",
    );
  });

  it("tells the owner which staff member cut which price", () => {
    expect(
      resolveNotificationMessage(
        buildNotification({
          type: "BRAND_STAFF_PRICE_DROP",
          metadata: {
            actor: { id: "a1", name: "Bikash", handle: "bikash", avatarUrl: null },
            productName: "Linen Shirt",
            priceDropFrom: 5000,
            priceDropTo: 3000,
          },
        }),
      ),
    ).toBe("Bikash lowered Linen Shirt from Rs. 5,000 to Rs. 3,000");
  });
});

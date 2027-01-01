import { ApprovedAccountKind, CrmItemKind, type Notification } from "@outfiqe/types";
import { describe, expect, it } from "vitest";

import { buildNotification } from "../testing/notificationFixtures";
import { resolveNotificationMessage } from "./resolveNotificationMessage";

const SITA = { id: "user-2", name: "Sita", handle: "sita", avatarUrl: null };

type MessageCase = [
  type: Notification["type"],
  metadata: Notification["metadata"],
  expectedMessage: string,
];

const DETAILED_MESSAGES: MessageCase[] = [
  ["LOOK_LIKED", { recentActors: [SITA] }, "Sita cheriqed your drop"],
  ["LOOK_COMMENTED", { actor: SITA }, "Sita chimed on your drop"],
  ["COMMENT_REPLIED", { actor: SITA }, "Sita replied to your chime"],
  ["NEW_FOLLOWER", { recentActors: [SITA] }, "Sita started following you"],
  ["NEW_BRAND_FOLLOWER", { recentActors: [SITA] }, "Sita started following your brand"],
  ["ACHIEVEMENT_UNLOCKED", { badgeName: "First drop" }, 'You unlocked the "First drop" badge'],
  ["LEVEL_UP", { levelName: "Gold" }, "You leveled up to Gold"],
  ["BRAND_APPLICATION_SUBMITTED", { brandName: "Meridian" }, "Meridian submitted an application"],
  [
    "PRODUCT_REVIEWED",
    { actor: SITA, rating: 5, productName: "Kurta" },
    "Sita left a 5-star review on Kurta",
  ],
  ["REVIEW_REQUESTED", { productName: "Kurta" }, "How was Kurta? Leave a review."],
  [
    "WITHDRAW_REQUEST_REJECTED",
    { rejectionReason: "Wrong account" },
    "Your withdrawal request was rejected: Wrong account",
  ],
  ["NEW_MESSAGE", { messagePreview: "Namaste" }, "Namaste"],
  [
    "CRM_ITEM_ASSIGNED",
    { crmItemKind: CrmItemKind.TICKET, crmItemTitle: "Late order" },
    'New ticket for you: "Late order"',
  ],
  ["SUPPORT_TICKET_CREATED", { supportSubject: "Refund" }, "New support request: Refund"],
  [
    "SUPPORT_TICKET_ASSIGNED",
    { supportSubject: "Refund" },
    "You were assigned support request: Refund",
  ],
  [
    "SUPPORT_TICKET_REPLY",
    { supportSubject: "Refund" },
    "New reply on your support request: Refund",
  ],
  [
    "SUPPORT_TICKET_RESOLVED",
    { supportSubject: "Refund" },
    "Your support request was resolved: Refund",
  ],
  ["ANNOUNCEMENT", { announcementTitle: "Dashain sale" }, "Dashain sale"],
  [
    "CRM_TICKET_UNASSIGNED",
    { crmItemTitle: "Late order" },
    'New ticket needs someone: "Late order"',
  ],
  [
    "CRM_MEMBER_JOINED",
    { crmMemberName: "Bipin", crmOrganizationName: "Meridian" },
    "Bipin joined Meridian",
  ],
  [
    "OUTFIT_ITEMS_SOLD_OUT",
    { productName: "Kurta", outfitTitle: "Tihar" },
    'Kurta in "Tihar" sold out. Swap to lock',
  ],
  [
    "ACCOUNT_APPROVED",
    { approvedAccountKind: ApprovedAccountKind.BRAND, brandName: "Meridian" },
    "Welcome to Outfiqe! Meridian is set up. Add your first products to start selling.",
  ],
];

const MESSAGES_WITH_MISSING_DETAILS: MessageCase[] = [
  ["LOOK_COMMENTED", {}, "Someone chimed on your drop"],
  ["COMMENT_REPLIED", {}, "Someone replied to your chime"],
  ["ACHIEVEMENT_UNLOCKED", {}, 'You unlocked the "badge" badge'],
  ["LEVEL_UP", {}, "You leveled up to the next level"],
  ["BRAND_APPLICATION_SUBMITTED", {}, "A brand submitted an application"],
  ["REVIEW_REQUESTED", {}, "How was your order? Leave a review."],
  ["WITHDRAW_REQUEST_REJECTED", {}, "Your withdrawal request was rejected"],
  ["NEW_MESSAGE", {}, "You have a new message"],
  ["CRM_ITEM_ASSIGNED", {}, "You have a new task"],
  ["SUPPORT_TICKET_CREATED", {}, "New support request: Untitled request"],
  ["SUPPORT_TICKET_ASSIGNED", {}, "You were assigned support request: Untitled request"],
  ["SUPPORT_TICKET_REPLY", {}, "New reply on your support request"],
  ["SUPPORT_TICKET_RESOLVED", {}, "Your support request was resolved"],
  ["ANNOUNCEMENT", {}, "New announcement"],
  ["CRM_TICKET_UNASSIGNED", {}, "A new ticket needs someone to look after it"],
  ["CRM_MEMBER_JOINED", {}, "Someone joined your team"],
  ["CRM_INVOICE_DUE", {}, "Your subscription renewal is due"],
  ["OUTFIT_ITEMS_SOLD_OUT", {}, "An item in an outfit build sold out. Swap to lock"],
  ["OUTFIT_OFFER_RECEIVED", {}, "A brand offered you money to drop an outfit build"],
  ["OUTFIT_OFFER_ACCEPTED", {}, "The muse accepted your offer on an outfit build"],
  ["LOGISTICS_STAFF_ALERT", {}, "A delivery needs attention"],
  ["BRAND_STAFF_CHANGED", {}, "A change was made to your brand's staff"],
  [
    "ACCOUNT_APPROVED",
    {},
    "Welcome to Outfiqe! You're now an approved muse. Drop your first look and tag the pieces you're wearing.",
  ],
];

const FIXED_MESSAGES: MessageCase[] = [
  ["COMMISSION_EARNED", {}, "You earned a new commission"],
  ["NEW_ORDER", {}, "You received a new order"],
  ["WITHDRAW_REQUEST_APPROVED", {}, "Your withdrawal request was approved"],
  ["WITHDRAW_REQUEST_PAID", {}, "Your withdrawal was paid out"],
  ["CRM_SUBSCRIPTION_CANCELED", {}, "Your CRM plan ended because it wasn't renewed"],
  ["LOGISTICS_BRAND_NOTICE", {}, "An order is waiting for you to mark its bag ready for pickup"],
  [
    "ORDER_DELIVERY_LATE",
    {},
    "Sorry, your order is running late. We're on it and will keep you posted",
  ],
];

describe("resolveNotificationMessage", () => {
  it.each(DETAILED_MESSAGES)("fills in the details of %s", (type, metadata, expectedMessage) => {
    expect(resolveNotificationMessage(buildNotification({ type, metadata }))).toBe(expectedMessage);
  });

  it.each(MESSAGES_WITH_MISSING_DETAILS)(
    "still reads well when %s has no details",
    (type, metadata, expectedMessage) => {
      expect(resolveNotificationMessage(buildNotification({ type, metadata }))).toBe(
        expectedMessage,
      );
    },
  );

  it.each(FIXED_MESSAGES)("uses one sentence for %s", (type, metadata, expectedMessage) => {
    expect(resolveNotificationMessage(buildNotification({ type, metadata }))).toBe(expectedMessage);
  });
});

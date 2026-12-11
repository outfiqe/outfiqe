import { describe, expect, it } from "vitest";

import {
  AccountClosureStatus,
  AccountStatus,
  MessageKind,
  UserRole,
} from "#generated/prisma/enums.js";

import { CLOSURE_PAYOUT_LINK_MAX_FAILED_ATTEMPTS } from "./account-privacy.constants.js";
import {
  createCollectionCapper,
  isImmediateClosureAccount,
  toBlockedSenderCutoffs,
  toClosureBlockers,
  toExportedChatMessage,
  toPayoutDetailsView,
} from "./account-privacy.utils.js";

const LIMIT = 2;

const nothingOutstanding = {
  OPEN_ORDERS: 0,
  RECENT_DELIVERIES: 0,
  UNSETTLED_REFUNDS: 0,
  OPEN_DELIVERY_DISPUTES: 0,
  OPEN_OUTFIT_OFFERS: 0,
  PAYOUT_ACCOUNT_NEEDED: 0,
};

describe("createCollectionCapper", () => {
  it("keeps a collection that fits within the cap", () => {
    const { capCollection, truncatedCollections } = createCollectionCapper(LIMIT);

    expect(capCollection("reviews", [1, 2])).toEqual([1, 2]);
    expect(truncatedCollections).toEqual([]);
  });

  it("cuts a longer collection to the cap and names it", () => {
    const { capCollection, truncatedCollections } = createCollectionCapper(LIMIT);

    expect(capCollection("orders", [1, 2, 3])).toEqual([1, 2]);
    expect(truncatedCollections).toEqual(["orders"]);
  });

  it("applies a per-call limit over the default", () => {
    const { capCollection, truncatedCollections } = createCollectionCapper(LIMIT);

    expect(capCollection("conversationMessages:abc", [1, 2, 3], 3)).toEqual([1, 2, 3]);
    expect(capCollection("conversationMessages:def", [1, 2], 1)).toEqual([1]);
    expect(truncatedCollections).toEqual(["conversationMessages:def"]);
  });
});

describe("toBlockedSenderCutoffs", () => {
  const blockedAt = new Date("2026-01-01T00:00:00Z");

  it("names the other person whichever side blocked", () => {
    const cutoffs = toBlockedSenderCutoffs(
      [
        { blockerId: "me", blockedId: "them", createdAt: blockedAt },
        { blockerId: "other", blockedId: "me", createdAt: blockedAt },
      ],
      "me",
    );

    expect(cutoffs).toEqual([
      { senderId: "them", blockedAt },
      { senderId: "other", blockedAt },
    ]);
  });
});

describe("toExportedChatMessage", () => {
  const sentAt = new Date("2026-01-02T00:00:00Z");
  const message = {
    id: "message-1",
    kind: MessageKind.USER,
    body: "Hello",
    createdAt: sentAt,
    deletedAt: null,
    outfitId: null,
    systemEvent: null,
    sender: { id: "them", name: "Maya", handle: "maya" },
    attachments: [{ url: "https://cdn.outfiqe.test/a.jpg", mimeType: "image/jpeg" }],
  };

  it("marks the caller's own messages", () => {
    expect(
      toExportedChatMessage({ ...message, sender: { ...message.sender, id: "me" } }, "me"),
    ).toMatchObject({ sender: { isYou: true } });
  });

  it("keeps only the date of a deleted message", () => {
    expect(toExportedChatMessage({ ...message, deletedAt: sentAt }, "me")).toEqual({
      id: "message-1",
      sentAt,
      deleted: true,
    });
  });

  it("describes a system event in words", () => {
    const exported = toExportedChatMessage(
      {
        ...message,
        kind: MessageKind.SYSTEM,
        body: null,
        systemEvent: { type: "MEMBER_LEFT" },
      },
      "me",
    );

    expect(exported).toMatchObject({ description: "Maya left" });
  });

  it("falls back to a generic description for an unreadable system event", () => {
    const exported = toExportedChatMessage(
      { ...message, kind: MessageKind.SYSTEM, systemEvent: { nonsense: true } },
      "me",
    );

    expect(exported).toMatchObject({ description: "Chat event" });
  });

  it("gives a build card its build id", () => {
    const exported = toExportedChatMessage(
      { ...message, kind: MessageKind.OUTFIT_CARD, outfitId: "outfit-1" },
      "me",
    );

    expect(exported).toMatchObject({ description: "Shared a build", outfitId: "outfit-1" });
  });
});

describe("isImmediateClosureAccount", () => {
  const customer = {
    role: UserRole.CUSTOMER,
    accountStatus: AccountStatus.ACTIVE,
    hasBrandMembership: false,
  };

  it("lets an active customer close at once", () => {
    expect(isImmediateClosureAccount(customer)).toBe(true);
  });

  it.each([
    { role: UserRole.BRAND_OWNER },
    { role: UserRole.RIDER },
    { role: UserRole.TENANT_STAFF },
    { role: UserRole.ADMIN },
    { accountStatus: AccountStatus.SUSPENDED },
    { accountStatus: AccountStatus.BANNED },
    { hasBrandMembership: true },
  ])("sends %o through a request", (difference) => {
    expect(isImmediateClosureAccount({ ...customer, ...difference })).toBe(false);
  });
});

describe("toClosureBlockers", () => {
  it("is empty when nothing is outstanding", () => {
    expect(toClosureBlockers(nothingOutstanding)).toEqual([]);
  });

  it("names each thing that is outstanding", () => {
    expect(
      toClosureBlockers({ ...nothingOutstanding, OPEN_ORDERS: 2, PAYOUT_ACCOUNT_NEEDED: 1 }),
    ).toEqual(["OPEN_ORDERS", "PAYOUT_ACCOUNT_NEEDED"]);
  });
});

describe("toPayoutDetailsView", () => {
  const now = new Date("2026-03-10T12:00:00.000Z");
  const blockedClosure = {
    status: AccountClosureStatus.COMPLETED,
    payoutBlockedAt: new Date("2026-03-01T00:00:00.000Z"),
    payoutSettledAt: null,
    payoutDetailLinks: [],
  };
  const futureExpiry = new Date("2026-03-12T12:00:00.000Z");

  it("waits for details with no link when the payout is blocked and nothing was sent", () => {
    expect(toPayoutDetailsView(blockedClosure, now)).toEqual({
      isAwaitingNewDetails: true,
      hasActiveLink: false,
      activeLinkExpiresAt: null,
    });
  });

  it("reports an unexpired link that still has attempts left", () => {
    const payoutDetailLinks = [{ expiresAt: futureExpiry, failedAttempts: 0 }];

    expect(toPayoutDetailsView({ ...blockedClosure, payoutDetailLinks }, now)).toEqual({
      isAwaitingNewDetails: true,
      hasActiveLink: true,
      activeLinkExpiresAt: futureExpiry.toISOString(),
    });
  });

  it.each([
    { expiresAt: new Date("2026-03-09T12:00:00.000Z"), failedAttempts: 0 },
    { expiresAt: futureExpiry, failedAttempts: CLOSURE_PAYOUT_LINK_MAX_FAILED_ATTEMPTS },
  ])("treats the link %o as no longer active", (deadLink) => {
    const view = toPayoutDetailsView({ ...blockedClosure, payoutDetailLinks: [deadLink] }, now);

    expect(view).toMatchObject({ hasActiveLink: false, activeLinkExpiresAt: null });
  });

  it.each([
    { payoutBlockedAt: null },
    { payoutSettledAt: new Date("2026-03-05T00:00:00.000Z") },
    { status: AccountClosureStatus.PENDING },
  ])("does not wait for details when %o", (difference) => {
    expect(
      toPayoutDetailsView({ ...blockedClosure, ...difference }, now).isAwaitingNewDetails,
    ).toBe(false);
  });
});

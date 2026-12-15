import { describe, expect, it } from "vitest";

import {
  AccountClosureStatus,
  AccountStatus,
  MessageKind,
  UserRole,
} from "#generated/prisma/enums.js";

import {
  createCollectionCapper,
  isImmediateClosureAccount,
  isOpenForFinalPayout,
  isRestrictedAccountStatus,
  isSmallBalance,
  toBlockedSenderCutoffs,
  toClosureBlockers,
  toExportedChatMessage,
} from "./account-privacy.utils.js";

const LIMIT = 2;

const nothingOutstanding = {
  OPEN_ORDERS: 0,
  RECENT_DELIVERIES: 0,
  UNSETTLED_REFUNDS: 0,
  OPEN_DELIVERY_DISPUTES: 0,
  OPEN_OUTFIT_OFFERS: 0,
  EARNINGS_PENDING: 0,
  WITHDRAWAL_IN_PROGRESS: 0,
  BALANCE_TO_WITHDRAW: 0,
  ACTIVE_DELIVERY_TASKS: 0,
  BANK_ACCOUNT_NEEDED: 0,
  BRAND_ORDERS_OPEN: 0,
  BRAND_EARNINGS_PENDING: 0,
  BRAND_BALANCE_TO_WITHDRAW: 0,
  BRAND_WITHDRAWAL_IN_PROGRESS: 0,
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
      toClosureBlockers({ ...nothingOutstanding, OPEN_ORDERS: 2, OPEN_OUTFIT_OFFERS: 1 }),
    ).toEqual(["OPEN_ORDERS", "OPEN_OUTFIT_OFFERS"]);
  });

  it("names the brand blockers after the personal ones", () => {
    expect(
      toClosureBlockers({
        ...nothingOutstanding,
        BRAND_WITHDRAWAL_IN_PROGRESS: 1,
        BRAND_ORDERS_OPEN: 3,
        BALANCE_TO_WITHDRAW: 1,
      }),
    ).toEqual(["BALANCE_TO_WITHDRAW", "BRAND_ORDERS_OPEN", "BRAND_WITHDRAWAL_IN_PROGRESS"]);
  });
});

describe("isSmallBalance", () => {
  const MINIMUM_WITHDRAWAL = 500;

  it.each([
    { balance: 1, expected: true },
    { balance: 499, expected: true },
    { balance: 500, expected: false },
    { balance: 501, expected: false },
    { balance: 0, expected: false },
  ])("is $expected for a balance of $balance", ({ balance, expected }) => {
    expect(isSmallBalance(balance, MINIMUM_WITHDRAWAL)).toBe(expected);
  });
});

describe("isRestrictedAccountStatus", () => {
  it.each([
    { accountStatus: AccountStatus.SUSPENDED, expected: true },
    { accountStatus: AccountStatus.BANNED, expected: true },
    { accountStatus: AccountStatus.ACTIVE, expected: false },
    { accountStatus: AccountStatus.CLOSURE_REQUESTED, expected: false },
  ])("is $expected for $accountStatus", ({ accountStatus, expected }) => {
    expect(isRestrictedAccountStatus(accountStatus)).toBe(expected);
  });
});

describe("isOpenForFinalPayout", () => {
  it.each([
    { status: AccountClosureStatus.PENDING, accountStatus: AccountStatus.ACTIVE, expected: true },
    {
      status: AccountClosureStatus.COMPLETED,
      accountStatus: AccountStatus.CLOSURE_REQUESTED,
      expected: true,
    },
    {
      status: AccountClosureStatus.COMPLETED,
      accountStatus: AccountStatus.ERASURE_PENDING,
      expected: true,
    },
    {
      status: AccountClosureStatus.COMPLETED,
      accountStatus: AccountStatus.ERASED,
      expected: false,
    },
    {
      status: AccountClosureStatus.COMPLETED,
      accountStatus: AccountStatus.ACTIVE,
      expected: false,
    },
    {
      status: AccountClosureStatus.CANCELLED,
      accountStatus: AccountStatus.CLOSURE_REQUESTED,
      expected: false,
    },
    {
      status: AccountClosureStatus.REOPENED,
      accountStatus: AccountStatus.ACTIVE,
      expected: false,
    },
  ])("is $expected for a $status request on a $accountStatus account", (scenario) => {
    expect(isOpenForFinalPayout(scenario)).toBe(scenario.expected);
  });
});

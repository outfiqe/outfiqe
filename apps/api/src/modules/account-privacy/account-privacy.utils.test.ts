import { describe, expect, it } from "vitest";

import { AccountStatus, UserRole } from "#generated/prisma/enums.js";

import {
  createCollectionCapper,
  isImmediateClosureAccount,
  toClosureBlockers,
} from "./account-privacy.utils.js";

const LIMIT = 2;

const nothingOutstanding = {
  OPEN_ORDERS: 0,
  RECENT_DELIVERIES: 0,
  UNSETTLED_REFUNDS: 0,
  OPEN_DELIVERY_DISPUTES: 0,
  UNPAID_COMMISSIONS: 0,
  OPEN_OUTFIT_OFFERS: 0,
  UNPAID_OFFER_PAYOUTS: 0,
  OPEN_WITHDRAW_REQUESTS: 0,
  AVAILABLE_BALANCE: 0,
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
      toClosureBlockers({ ...nothingOutstanding, OPEN_ORDERS: 2, AVAILABLE_BALANCE: 150 }),
    ).toEqual(["OPEN_ORDERS", "AVAILABLE_BALANCE"]);
  });
});

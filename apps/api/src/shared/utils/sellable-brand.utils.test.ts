import { describe, expect, it } from "vitest";

import { AccountStatus } from "#generated/prisma/enums.js";

import { isBrandSellable } from "./sellable-brand.utils.js";

describe("isBrandSellable", () => {
  it("allows an active brand with no selling hold", () => {
    expect(isBrandSellable({ accountStatus: AccountStatus.ACTIVE, sellingHeldAt: null })).toBe(
      true,
    );
  });

  it("refuses an active brand whose selling is held", () => {
    expect(
      isBrandSellable({ accountStatus: AccountStatus.ACTIVE, sellingHeldAt: new Date() }),
    ).toBe(false);
  });

  it("refuses a suspended brand", () => {
    expect(isBrandSellable({ accountStatus: AccountStatus.SUSPENDED, sellingHeldAt: null })).toBe(
      false,
    );
  });
});

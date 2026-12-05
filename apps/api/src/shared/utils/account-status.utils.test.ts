import { describe, expect, it } from "vitest";

import { AccountStatus } from "#generated/prisma/enums.js";

import { isClosedAccountStatus, isIrreversibleAccountStatus } from "./account-status.utils.js";

describe("isClosedAccountStatus", () => {
  it.each([AccountStatus.CLOSURE_REQUESTED, AccountStatus.ERASURE_PENDING, AccountStatus.ERASED])(
    "treats %s as closed",
    (accountStatus) => {
      expect(isClosedAccountStatus(accountStatus)).toBe(true);
    },
  );

  it.each([AccountStatus.ACTIVE, AccountStatus.SUSPENDED, AccountStatus.BANNED])(
    "does not treat %s as closed",
    (accountStatus) => {
      expect(isClosedAccountStatus(accountStatus)).toBe(false);
    },
  );
});

describe("isIrreversibleAccountStatus", () => {
  it.each([AccountStatus.ERASURE_PENDING, AccountStatus.ERASED])(
    "treats %s as having no way back",
    (accountStatus) => {
      expect(isIrreversibleAccountStatus(accountStatus)).toBe(true);
    },
  );

  it("leaves a requested closure reopenable", () => {
    expect(isIrreversibleAccountStatus(AccountStatus.CLOSURE_REQUESTED)).toBe(false);
  });
});

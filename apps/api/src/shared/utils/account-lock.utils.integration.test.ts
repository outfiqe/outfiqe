import { randomUUID } from "node:crypto";

import { describe, expect, it } from "vitest";

import { prisma } from "#db/prisma.js";
import { AccountStatus } from "#generated/prisma/enums.js";
import { createBuyer } from "#test/integration/order-fixtures.js";

import { lockAccountAndCheckOpen } from "./account-lock.utils.js";

const createUserWithStatus = async (accountStatus: AccountStatus) => {
  const buyer = await createBuyer();
  return prisma.user.update({ where: { id: buyer.id }, data: { accountStatus } });
};

describe("lockAccountAndCheckOpen", () => {
  it("reports an active account as open", async () => {
    const user = await createUserWithStatus(AccountStatus.ACTIVE);

    expect(await prisma.$transaction((tx) => lockAccountAndCheckOpen(user.id, tx))).toBe(true);
  });

  it.each([AccountStatus.CLOSURE_REQUESTED, AccountStatus.ERASURE_PENDING, AccountStatus.ERASED])(
    "reports a %s account as not open",
    async (accountStatus) => {
      const user = await createUserWithStatus(accountStatus);

      expect(await prisma.$transaction((tx) => lockAccountAndCheckOpen(user.id, tx))).toBe(false);
    },
  );

  it("reports a missing user as not open", async () => {
    expect(await prisma.$transaction((tx) => lockAccountAndCheckOpen(randomUUID(), tx))).toBe(
      false,
    );
  });
});

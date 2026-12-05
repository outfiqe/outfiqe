import { describe, expect, it } from "vitest";

import { prisma } from "#db/prisma.js";
import { createOrder } from "#test/integration/order-fixtures.js";
import { createSignedInUser } from "#test/integration/policy-fixtures.js";

describe("deleting a user", () => {
  it("is refused while the user has an order, so the record survives", async () => {
    const { userId } = await createSignedInUser();
    await createOrder(userId, "DELIVERED");

    await expect(prisma.user.delete({ where: { id: userId } })).rejects.toThrow();

    expect(await prisma.order.count({ where: { userId } })).toBe(1);
  });
});

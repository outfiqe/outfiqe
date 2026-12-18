import { beforeEach, describe, expect, it, vi } from "vitest";

import { prisma } from "#db/prisma.js";
import { BrandActivityAction } from "#generated/prisma/enums.js";

import { recordBrandStaffActivity } from "./crm-access.brand-activity.js";

const { insert } = vi.hoisted(() => ({ insert: vi.fn() }));

vi.mock("#db/prisma.js", () => ({ prisma: { client: "prisma" } }));
vi.mock("#modules/brand-activity/brand-activity.repository.js", () => ({
  brandActivityRepository: { insert },
}));

const client = prisma;
const actor = { userId: "owner-id", ipAddress: "10.0.0.1" };
const entry = {
  actor,
  action: BrandActivityAction.STAFF_REMOVED,
  target: { type: "staff_member", id: "membership-id" },
};

describe("recordBrandStaffActivity", () => {
  beforeEach(() => {
    insert.mockReset();
  });

  it("records the entry against the workspace's brand", async () => {
    await recordBrandStaffActivity(client, { linkedBrandId: "brand-id" }, entry);

    expect(insert).toHaveBeenCalledWith(client, {
      brandId: "brand-id",
      actor,
      action: BrandActivityAction.STAFF_REMOVED,
      target: entry.target,
      changes: undefined,
    });
  });

  it("does nothing for a workspace that isn't linked to a brand", async () => {
    await recordBrandStaffActivity(client, { linkedBrandId: null }, entry);

    expect(insert).not.toHaveBeenCalled();
  });

  it("fails loudly when a brand workspace change has no actor", async () => {
    await expect(
      recordBrandStaffActivity(
        client,
        { linkedBrandId: "brand-id" },
        { ...entry, actor: undefined },
      ),
    ).rejects.toThrow("needs an actor");
    expect(insert).not.toHaveBeenCalled();
  });
});

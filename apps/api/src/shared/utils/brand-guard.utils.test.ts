import { beforeEach, describe, expect, it, vi } from "vitest";

import { BrandPermission } from "#constants/enums/brand-permission.enum.js";
import { AccountStatus, BrandRole } from "#generated/prisma/enums.js";

import { requireBrandAccess, requireBrandOwnership } from "./brand-guard.utils.js";

const { findByMemberUserId } = vi.hoisted(() => ({ findByMemberUserId: vi.fn() }));

vi.mock("#modules/brands/brand.repository.js", () => ({
  brandRepository: { findByMemberUserId },
}));

const USER_ID = "user-id";
const BRAND_ID = "brand-id";

const mockMembership = (
  membershipRole: BrandRole,
  accountStatus: AccountStatus = AccountStatus.ACTIVE,
) => {
  findByMemberUserId.mockResolvedValue({
    brand: { id: BRAND_ID, accountStatus },
    membershipRole,
  });
};

const PERMISSION_DENIED = { code: "BRAND_PERMISSION_DENIED", status: 403 };

describe("requireBrandAccess", () => {
  beforeEach(() => {
    findByMemberUserId.mockReset();
  });

  it.each(Object.values(BrandPermission))("lets the owner through for %s", async (permission) => {
    mockMembership(BrandRole.OWNER);

    await expect(requireBrandAccess(USER_ID, permission)).resolves.toBe(BRAND_ID);
  });

  it.each(Object.values(BrandPermission))("refuses a staff member for %s", async (permission) => {
    mockMembership(BrandRole.STAFF);

    await expect(requireBrandAccess(USER_ID, permission)).rejects.toMatchObject(PERMISSION_DENIED);
  });

  it("reports a missing brand as not found", async () => {
    findByMemberUserId.mockResolvedValue(null);

    await expect(requireBrandAccess(USER_ID, BrandPermission.PRODUCTS_VIEW)).rejects.toMatchObject({
      code: "BRAND_NOT_FOUND",
      status: 404,
    });
  });

  it("checks suspension before permission", async () => {
    mockMembership(BrandRole.STAFF, AccountStatus.SUSPENDED);

    await expect(requireBrandAccess(USER_ID, BrandPermission.PRODUCTS_VIEW)).rejects.toMatchObject({
      code: "BRAND_SUSPENDED",
      status: 403,
    });
  });
});

describe("requireBrandOwnership", () => {
  beforeEach(() => {
    findByMemberUserId.mockReset();
  });

  it("lets the owner through", async () => {
    mockMembership(BrandRole.OWNER);

    await expect(requireBrandOwnership(USER_ID)).resolves.toBe(BRAND_ID);
  });

  it("refuses a staff member", async () => {
    mockMembership(BrandRole.STAFF);

    await expect(requireBrandOwnership(USER_ID)).rejects.toMatchObject(PERMISSION_DENIED);
  });

  it("reports a missing brand as not found", async () => {
    findByMemberUserId.mockResolvedValue(null);

    await expect(requireBrandOwnership(USER_ID)).rejects.toMatchObject({
      code: "BRAND_NOT_FOUND",
      status: 404,
    });
  });

  it("checks suspension before ownership", async () => {
    mockMembership(BrandRole.STAFF, AccountStatus.SUSPENDED);

    await expect(requireBrandOwnership(USER_ID)).rejects.toMatchObject({
      code: "BRAND_SUSPENDED",
      status: 403,
    });
  });
});

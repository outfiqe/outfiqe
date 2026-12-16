import { beforeEach, describe, expect, it, vi } from "vitest";

import { BrandPermission } from "#constants/enums/brand-permission.enum.js";
import { AccountStatus, BrandRole } from "#generated/prisma/enums.js";
import { OWNER_ONLY_ATTEMPT } from "#modules/brand-activity/brand-activity.constants.js";

import { requireBrandAccess, requireBrandOwnership } from "./brand-guard.utils.js";

const { findByMemberUserId } = vi.hoisted(() => ({ findByMemberUserId: vi.fn() }));

const { recordDeniedAccess } = vi.hoisted(() => ({ recordDeniedAccess: vi.fn() }));

vi.mock("#modules/brand-activity/brand-activity.recorder.js", () => ({
  brandActivityRecorder: { recordDeniedAccess },
}));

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
    recordDeniedAccess.mockReset();
  });

  it.each(Object.values(BrandPermission))("lets the owner through for %s", async (permission) => {
    mockMembership(BrandRole.OWNER);

    await expect(requireBrandAccess(USER_ID, permission)).resolves.toBe(BRAND_ID);
  });

  it.each(Object.values(BrandPermission))("refuses a staff member for %s", async (permission) => {
    mockMembership(BrandRole.STAFF);

    await expect(requireBrandAccess(USER_ID, permission)).rejects.toMatchObject(PERMISSION_DENIED);
  });

  it("records the refused permission against the brand and the staff member", async () => {
    mockMembership(BrandRole.STAFF);

    await expect(requireBrandAccess(USER_ID, BrandPermission.PRICES_MANAGE)).rejects.toMatchObject(
      PERMISSION_DENIED,
    );

    expect(recordDeniedAccess).toHaveBeenCalledWith({
      brandId: BRAND_ID,
      userId: USER_ID,
      attemptedPermission: BrandPermission.PRICES_MANAGE,
    });
  });

  it("records nothing when the owner is let through", async () => {
    mockMembership(BrandRole.OWNER);

    await requireBrandAccess(USER_ID, BrandPermission.PRICES_MANAGE);

    expect(recordDeniedAccess).not.toHaveBeenCalled();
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
    recordDeniedAccess.mockReset();
  });

  it("lets the owner through", async () => {
    mockMembership(BrandRole.OWNER);

    await expect(requireBrandOwnership(USER_ID)).resolves.toBe(BRAND_ID);
  });

  it("refuses a staff member and records the owner-only attempt", async () => {
    mockMembership(BrandRole.STAFF);

    await expect(requireBrandOwnership(USER_ID)).rejects.toMatchObject(PERMISSION_DENIED);

    expect(recordDeniedAccess).toHaveBeenCalledWith({
      brandId: BRAND_ID,
      userId: USER_ID,
      attemptedPermission: OWNER_ONLY_ATTEMPT,
    });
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

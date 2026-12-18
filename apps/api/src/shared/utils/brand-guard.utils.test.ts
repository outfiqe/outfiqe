import { beforeEach, describe, expect, it, vi } from "vitest";

import { BrandPermission } from "#constants/enums/brand-permission.enum.js";
import { AccountStatus, BrandRole } from "#generated/prisma/enums.js";
import {
  OWNER_ONLY_ATTEMPT,
  SELF_DEALING_ATTEMPT,
} from "#modules/brand-activity/brand-activity.constants.js";
import type { BrandActor } from "#modules/brand-activity/brand-activity.types.js";

import {
  hasBrandPermission,
  refuseSelfDealing,
  requireBrandAccess,
  requireBrandMembership,
  requireBrandOwnership,
} from "./brand-guard.utils.js";

const { findByMemberUserId, findWorkspaceAccess, findAccountStatus, findOwnerUserId } = vi.hoisted(
  () => ({
    findByMemberUserId: vi.fn(),
    findWorkspaceAccess: vi.fn(),
    findAccountStatus: vi.fn(),
    findOwnerUserId: vi.fn(),
  }),
);

const { recordDeniedAccess } = vi.hoisted(() => ({ recordDeniedAccess: vi.fn() }));

vi.mock("#modules/brand-activity/brand-activity.recorder.js", () => ({
  brandActivityRecorder: { recordDeniedAccess },
}));

vi.mock("#modules/brands/brand.repository.js", () => ({
  brandRepository: { findByMemberUserId, findWorkspaceAccess, findAccountStatus, findOwnerUserId },
}));

const USER_ID = "user-id";
const BRAND_ID = "brand-id";
const ORGANIZATION_ID = "organization-id";
const MAIN_SITE_ACTOR: BrandActor = { userId: USER_ID, ipAddress: null };
const WORKSPACE_ACTOR: BrandActor = {
  ...MAIN_SITE_ACTOR,
  workspace: { organizationId: ORGANIZATION_ID },
};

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

    await expect(requireBrandAccess(MAIN_SITE_ACTOR, permission)).resolves.toBe(BRAND_ID);
  });

  it.each(Object.values(BrandPermission))("refuses a staff member for %s", async (permission) => {
    mockMembership(BrandRole.STAFF);

    await expect(requireBrandAccess(MAIN_SITE_ACTOR, permission)).rejects.toMatchObject(
      PERMISSION_DENIED,
    );
  });

  it("records the refused permission against the brand and the staff member", async () => {
    mockMembership(BrandRole.STAFF);

    await expect(
      requireBrandAccess(MAIN_SITE_ACTOR, BrandPermission.PRICES_MANAGE),
    ).rejects.toMatchObject(PERMISSION_DENIED);

    expect(recordDeniedAccess).toHaveBeenCalledWith({
      brandId: BRAND_ID,
      userId: USER_ID,
      attemptedPermission: BrandPermission.PRICES_MANAGE,
    });
  });

  it("records nothing when the owner is let through", async () => {
    mockMembership(BrandRole.OWNER);

    await requireBrandAccess(MAIN_SITE_ACTOR, BrandPermission.PRICES_MANAGE);

    expect(recordDeniedAccess).not.toHaveBeenCalled();
  });

  it("reports a missing brand as not found", async () => {
    findByMemberUserId.mockResolvedValue(null);

    await expect(
      requireBrandAccess(MAIN_SITE_ACTOR, BrandPermission.PRODUCTS_VIEW),
    ).rejects.toMatchObject({
      code: "BRAND_NOT_FOUND",
      status: 404,
    });
  });

  it("checks suspension before permission", async () => {
    mockMembership(BrandRole.STAFF, AccountStatus.SUSPENDED);

    await expect(
      requireBrandAccess(MAIN_SITE_ACTOR, BrandPermission.PRODUCTS_VIEW),
    ).rejects.toMatchObject({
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

    await expect(requireBrandOwnership(MAIN_SITE_ACTOR)).resolves.toBe(BRAND_ID);
  });

  it("refuses a staff member and records the owner-only attempt", async () => {
    mockMembership(BrandRole.STAFF);

    await expect(requireBrandOwnership(MAIN_SITE_ACTOR)).rejects.toMatchObject(PERMISSION_DENIED);

    expect(recordDeniedAccess).toHaveBeenCalledWith({
      brandId: BRAND_ID,
      userId: USER_ID,
      attemptedPermission: OWNER_ONLY_ATTEMPT,
    });
  });

  it("reports a missing brand as not found", async () => {
    findByMemberUserId.mockResolvedValue(null);

    await expect(requireBrandOwnership(MAIN_SITE_ACTOR)).rejects.toMatchObject({
      code: "BRAND_NOT_FOUND",
      status: 404,
    });
  });

  it("checks suspension before ownership", async () => {
    mockMembership(BrandRole.STAFF, AccountStatus.SUSPENDED);

    await expect(requireBrandOwnership(MAIN_SITE_ACTOR)).rejects.toMatchObject({
      code: "BRAND_SUSPENDED",
      status: 403,
    });
  });
});

type WorkspaceAccessOverrides = {
  isActiveMember?: boolean;
  permissionKeys?: string[];
  accountStatus?: AccountStatus;
  ownerUserId?: string;
};

const mockWorkspaceAccess = ({
  isActiveMember = true,
  permissionKeys = [],
  accountStatus = AccountStatus.ACTIVE,
  ownerUserId = "someone-else",
}: WorkspaceAccessOverrides = {}) => {
  findWorkspaceAccess.mockResolvedValue({ brandId: BRAND_ID, isActiveMember, permissionKeys });
  findAccountStatus.mockResolvedValue(accountStatus);
  findOwnerUserId.mockResolvedValue(ownerUserId);
};

describe("requireBrandAccess in a brand workspace", () => {
  beforeEach(() => {
    findByMemberUserId.mockReset();
    findWorkspaceAccess.mockReset();
    findAccountStatus.mockReset();
    findOwnerUserId.mockReset();
    recordDeniedAccess.mockReset();
  });

  it("takes the brand from the workspace and never from the brand memberships", async () => {
    mockWorkspaceAccess({ permissionKeys: [BrandPermission.PRODUCTS_EDIT] });

    await expect(requireBrandAccess(WORKSPACE_ACTOR, BrandPermission.PRODUCTS_EDIT)).resolves.toBe(
      BRAND_ID,
    );

    expect(findWorkspaceAccess).toHaveBeenCalledWith(USER_ID, ORGANIZATION_ID);
    expect(findByMemberUserId).not.toHaveBeenCalled();
  });

  it("lets a staff member through for a permission their role holds", async () => {
    mockWorkspaceAccess({ permissionKeys: [BrandPermission.STOCK_MANAGE] });

    await expect(requireBrandAccess(WORKSPACE_ACTOR, BrandPermission.STOCK_MANAGE)).resolves.toBe(
      BRAND_ID,
    );

    expect(recordDeniedAccess).not.toHaveBeenCalled();
  });

  it("refuses a staff member for a permission their role lacks and records it", async () => {
    mockWorkspaceAccess({ permissionKeys: [BrandPermission.STOCK_MANAGE] });

    await expect(
      requireBrandAccess(WORKSPACE_ACTOR, BrandPermission.PRICES_MANAGE),
    ).rejects.toMatchObject(PERMISSION_DENIED);

    expect(recordDeniedAccess).toHaveBeenCalledWith({
      brandId: BRAND_ID,
      userId: USER_ID,
      attemptedPermission: BrandPermission.PRICES_MANAGE,
    });
  });

  it.each(Object.values(BrandPermission))(
    "lets the brand owner through for %s without a role grant",
    async (permission) => {
      mockWorkspaceAccess({ ownerUserId: USER_ID });

      await expect(requireBrandAccess(WORKSPACE_ACTOR, permission)).resolves.toBe(BRAND_ID);
    },
  );

  it("refuses a member whose membership is no longer active, even with the permission", async () => {
    mockWorkspaceAccess({
      isActiveMember: false,
      permissionKeys: [BrandPermission.PRODUCTS_EDIT],
      ownerUserId: USER_ID,
    });

    await expect(
      requireBrandAccess(WORKSPACE_ACTOR, BrandPermission.PRODUCTS_EDIT),
    ).rejects.toMatchObject(PERMISSION_DENIED);

    expect(recordDeniedAccess).toHaveBeenCalledWith({
      brandId: BRAND_ID,
      userId: USER_ID,
      attemptedPermission: BrandPermission.PRODUCTS_EDIT,
    });
  });

  it("refuses someone who has no membership in that workspace, or whose workspace has no brand", async () => {
    findWorkspaceAccess.mockResolvedValue(null);

    await expect(
      requireBrandAccess(WORKSPACE_ACTOR, BrandPermission.PRODUCTS_VIEW),
    ).rejects.toMatchObject(PERMISSION_DENIED);

    expect(recordDeniedAccess).not.toHaveBeenCalled();
  });

  it("refuses when the brand is suspended", async () => {
    mockWorkspaceAccess({
      accountStatus: AccountStatus.SUSPENDED,
      permissionKeys: [BrandPermission.PRODUCTS_VIEW],
    });

    await expect(
      requireBrandAccess(WORKSPACE_ACTOR, BrandPermission.PRODUCTS_VIEW),
    ).rejects.toMatchObject({ code: "BRAND_SUSPENDED", status: 403 });
  });
});

describe("requireBrandOwnership in a brand workspace", () => {
  beforeEach(() => {
    findWorkspaceAccess.mockReset();
    findAccountStatus.mockReset();
    findOwnerUserId.mockReset();
    recordDeniedAccess.mockReset();
  });

  it("lets the brand owner through", async () => {
    mockWorkspaceAccess({ ownerUserId: USER_ID });

    await expect(requireBrandOwnership(WORKSPACE_ACTOR)).resolves.toBe(BRAND_ID);
  });

  it("refuses a staff member holding every permission and records the owner-only attempt", async () => {
    mockWorkspaceAccess({ permissionKeys: Object.values(BrandPermission) });

    await expect(requireBrandOwnership(WORKSPACE_ACTOR)).rejects.toMatchObject(PERMISSION_DENIED);

    expect(recordDeniedAccess).toHaveBeenCalledWith({
      brandId: BRAND_ID,
      userId: USER_ID,
      attemptedPermission: OWNER_ONLY_ATTEMPT,
    });
  });
});

describe("requireBrandMembership", () => {
  beforeEach(() => {
    findByMemberUserId.mockReset();
    findWorkspaceAccess.mockReset();
    findAccountStatus.mockReset();
    findOwnerUserId.mockReset();
  });

  it("lets an active workspace member through without any permission", async () => {
    mockWorkspaceAccess();

    await expect(requireBrandMembership(WORKSPACE_ACTOR)).resolves.toBe(BRAND_ID);
  });

  it("refuses a workspace member whose membership is no longer active", async () => {
    mockWorkspaceAccess({ isActiveMember: false });

    await expect(requireBrandMembership(WORKSPACE_ACTOR)).rejects.toMatchObject(PERMISSION_DENIED);
  });

  it("lets a main-site brand member through", async () => {
    mockMembership(BrandRole.OWNER);

    await expect(requireBrandMembership(MAIN_SITE_ACTOR)).resolves.toBe(BRAND_ID);
  });
});

describe("hasBrandPermission", () => {
  beforeEach(() => {
    findByMemberUserId.mockReset();
    findWorkspaceAccess.mockReset();
    findAccountStatus.mockReset();
    findOwnerUserId.mockReset();
    recordDeniedAccess.mockReset();
  });

  it("answers for a staff member's role without recording anything", async () => {
    mockWorkspaceAccess({ permissionKeys: [BrandPermission.OVERVIEW_VIEW] });

    await expect(hasBrandPermission(WORKSPACE_ACTOR, BrandPermission.OVERVIEW_VIEW)).resolves.toBe(
      true,
    );
    await expect(hasBrandPermission(WORKSPACE_ACTOR, BrandPermission.EARNINGS_VIEW)).resolves.toBe(
      false,
    );
    expect(recordDeniedAccess).not.toHaveBeenCalled();
  });

  it("answers yes for the owner and no for an inactive member", async () => {
    mockWorkspaceAccess({ ownerUserId: USER_ID });
    await expect(hasBrandPermission(WORKSPACE_ACTOR, BrandPermission.EARNINGS_VIEW)).resolves.toBe(
      true,
    );

    mockWorkspaceAccess({ isActiveMember: false, permissionKeys: [BrandPermission.EARNINGS_VIEW] });
    await expect(hasBrandPermission(WORKSPACE_ACTOR, BrandPermission.EARNINGS_VIEW)).resolves.toBe(
      false,
    );
  });
});

describe("refuseSelfDealing", () => {
  beforeEach(() => {
    recordDeniedAccess.mockReset();
  });

  it("records the attempt as denied and raises the self-dealing error", async () => {
    await expect(refuseSelfDealing(MAIN_SITE_ACTOR, BRAND_ID)).rejects.toMatchObject({
      code: "BRAND_SELF_DEALING",
      status: 403,
    });

    expect(recordDeniedAccess).toHaveBeenCalledWith({
      brandId: BRAND_ID,
      userId: USER_ID,
      attemptedPermission: SELF_DEALING_ATTEMPT,
    });
  });
});

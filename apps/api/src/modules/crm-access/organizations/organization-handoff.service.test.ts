import { OWNER_HANDOFF_STATUS } from "@outfiqe/utils";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { OrganizationListItem } from "../crm-access.types.js";

const ORGANIZATION_ID = "org-1";
const HEAD_MEMBERSHIP_ID = "membership-head";
const OWNER_MEMBERSHIP_ID = "membership-owner";
const BRAND_OWNER_USER_ID = "user-owner";
const ADMIN_ROLE_ID = "role-admin";

const mocks = vi.hoisted(() => ({
  findOrganizationListItem: vi.fn(),
  findBuiltInAdminRoleId: vi.fn(),
  activateOwnerAndRevokeLiveTransfers: vi.fn(),
  findOwnerUserId: vi.fn(),
  findUserById: vi.fn(),
  createOwnershipTransfer: vi.fn(),
}));

vi.mock("#modules/brands/brand.repository.js", () => ({
  brandRepository: { findOwnerUserId: mocks.findOwnerUserId },
}));
vi.mock("#modules/users/user.repository.js", () => ({
  userRepository: { findById: mocks.findUserById },
}));
vi.mock("./organization.repository.js", () => ({
  crmOrganizationRepository: { findOrganizationListItem: mocks.findOrganizationListItem },
}));
vi.mock("./organization-handoff.repository.js", () => ({
  crmOrganizationHandoffRepository: {
    findBuiltInAdminRoleId: mocks.findBuiltInAdminRoleId,
    activateOwnerAndRevokeLiveTransfers: mocks.activateOwnerAndRevokeLiveTransfers,
  },
}));
vi.mock("../ownership-transfer/ownership-transfer.service.js", () => ({
  crmOwnershipTransferService: { createOwnershipTransfer: mocks.createOwnershipTransfer },
}));

const { crmOrganizationHandoffService } = await import("./organization-handoff.service.js");

const stuckWorkspace: OrganizationListItem = {
  id: ORGANIZATION_ID,
  name: "Aamo Studio",
  subdomain: "aamo",
  isPlatformOrg: false,
  plan: "trial",
  trialEndsAt: null,
  trialStaffSeats: null,
  trialGrantedAt: null,
  trialEndedEarlyAt: null,
  superAdminMembershipId: HEAD_MEMBERSHIP_ID,
  linkedBrandId: "brand-1",
  createdAt: new Date("2026-12-01T00:00:00Z"),
  updatedAt: new Date("2026-12-01T00:00:00Z"),
  linkedBrandName: "Aamo",
  memberCount: 1,
  ownerName: "Outfiqe Admin",
  subscriptionStatus: null,
  lastCrmActivityAt: null,
  ownerHandoff: { status: OWNER_HANDOFF_STATUS.NO_OWNER_INVITED, expiresAt: null, ownerName: null },
};

beforeEach(() => {
  vi.resetAllMocks();
  mocks.findOrganizationListItem.mockResolvedValue(stuckWorkspace);
  mocks.findOwnerUserId.mockResolvedValue(BRAND_OWNER_USER_ID);
  mocks.findUserById.mockResolvedValue({ id: BRAND_OWNER_USER_ID });
  mocks.findBuiltInAdminRoleId.mockResolvedValue(ADMIN_ROLE_ID);
  mocks.activateOwnerAndRevokeLiveTransfers.mockResolvedValue({ id: OWNER_MEMBERSHIP_ID });
  mocks.createOwnershipTransfer.mockResolvedValue(undefined);
});

describe("sendWorkspaceToBrandOwner", () => {
  it("revokes live requests, then asks the brand owner to take over and drop the staff head", async () => {
    await crmOrganizationHandoffService.sendWorkspaceToBrandOwner(ORGANIZATION_ID);

    expect(mocks.activateOwnerAndRevokeLiveTransfers).toHaveBeenCalledWith(
      ORGANIZATION_ID,
      BRAND_OWNER_USER_ID,
      ADMIN_ROLE_ID,
    );
    expect(mocks.createOwnershipTransfer).toHaveBeenCalledWith(
      stuckWorkspace,
      HEAD_MEMBERSHIP_ID,
      OWNER_MEMBERSHIP_ID,
      true,
    );
    expect(mocks.activateOwnerAndRevokeLiveTransfers.mock.invocationCallOrder[0]).toBeLessThan(
      mocks.createOwnershipTransfer.mock.invocationCallOrder[0] ?? 0,
    );
  });

  it("returns the reloaded workspace", async () => {
    const reloaded = {
      ...stuckWorkspace,
      ownerHandoff: {
        status: OWNER_HANDOFF_STATUS.AWAITING_OWNER,
        expiresAt: new Date(),
        ownerName: "Owner",
      },
    };
    mocks.findOrganizationListItem
      .mockResolvedValueOnce(stuckWorkspace)
      .mockResolvedValueOnce(reloaded);

    await expect(
      crmOrganizationHandoffService.sendWorkspaceToBrandOwner(ORGANIZATION_ID),
    ).resolves.toBe(reloaded);
  });

  it("answers not found for an unknown workspace", async () => {
    mocks.findOrganizationListItem.mockResolvedValue(null);

    await expect(
      crmOrganizationHandoffService.sendWorkspaceToBrandOwner(ORGANIZATION_ID),
    ).rejects.toMatchObject({ code: "ORGANIZATION_NOT_FOUND" });
  });

  it.each([
    ["has no hand-off to make", { ownerHandoff: null }],
    ["is not linked to a brand", { linkedBrandId: null }],
  ])("refuses a workspace that %s", async (_label, change) => {
    mocks.findOrganizationListItem.mockResolvedValue({ ...stuckWorkspace, ...change });

    await expect(
      crmOrganizationHandoffService.sendWorkspaceToBrandOwner(ORGANIZATION_ID),
    ).rejects.toMatchObject({ code: "OWNER_HANDOFF_NOT_NEEDED" });
    expect(mocks.createOwnershipTransfer).not.toHaveBeenCalled();
  });

  it("refuses when the brand has no owner account and changes nothing", async () => {
    mocks.findOwnerUserId.mockResolvedValue(null);

    await expect(
      crmOrganizationHandoffService.sendWorkspaceToBrandOwner(ORGANIZATION_ID),
    ).rejects.toMatchObject({ code: "BRAND_HAS_NO_OWNER" });
    expect(mocks.activateOwnerAndRevokeLiveTransfers).not.toHaveBeenCalled();
  });
});

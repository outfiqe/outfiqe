import { OWNER_HANDOFF_STATUS } from "@outfiqe/utils";
import { describe, expect, it } from "vitest";

import { MembershipStatus, SubscriptionStatus, UserRole } from "#generated/prisma/enums.js";

import type {
  LatestOwnershipTransferState,
  MembershipJoinRow,
  MembershipWithRole,
  MyWorkspaceJoinRow,
  OrganizationInviteRecord,
  OrganizationRecord,
  OwnershipTransferJoinRow,
} from "./crm-access.types.js";
import {
  buildOrganizationAdminUrl,
  canAccountRoleJoinByInvite,
  canDeleteRole,
  deriveOwnerHandoff,
  extractSubdomain,
  findUnselectablePermissionKeys,
  isAwaitingBrandOwner,
  resolveSeatLimit,
  resolveTenantHostname,
  toInviteSummary,
  toMembershipSummary,
  toMyWorkspaceSummary,
  toOrganizationWithViewerContext,
  toPendingOwnershipTransferSummary,
} from "./crm-access.utils.js";

const AN_HOUR_MS = 60 * 60 * 1000;

const organization: OrganizationRecord = {
  id: "org-1",
  name: "Acme",
  subdomain: "acme",
  isPlatformOrg: false,
  plan: "pro",
  trialEndsAt: null,
  trialStaffSeats: null,
  trialGrantedAt: null,
  trialEndedEarlyAt: null,
  superAdminMembershipId: "mem-super",
  linkedBrandId: null,
  createdAt: new Date("2026-01-01T00:00:00Z"),
  updatedAt: new Date("2026-01-02T00:00:00Z"),
};

const superAdminMembership: MembershipWithRole = {
  id: "mem-super",
  userId: "user-1",
  organizationId: "org-1",
  roleId: "role-1",
  status: MembershipStatus.ACTIVE,
  isPlatformSuperAdmin: false,
  createdAt: new Date("2026-01-01T00:00:00Z"),
  updatedAt: new Date("2026-01-01T00:00:00Z"),
  role: {
    id: "role-1",
    organizationId: "org-1",
    name: "Owner",
    isBuiltIn: true,
    createdAt: new Date("2026-01-01T00:00:00Z"),
    updatedAt: new Date("2026-01-01T00:00:00Z"),
    permissionKeys: ["tickets:read", "deals:write"],
  },
};

const inviteRecord = (
  overrides: Partial<OrganizationInviteRecord>,
): OrganizationInviteRecord & { roleName: string } => ({
  id: "invite-1",
  organizationId: "org-1",
  email: "new@acme.test",
  roleId: "role-1",
  roleName: "Support",
  tokenHash: "hash",
  expiresAt: new Date(Date.now() + AN_HOUR_MS),
  acceptedAt: null,
  revokedAt: null,
  invitedById: "user-1",
  createdAt: new Date("2026-01-01T00:00:00Z"),
  ...overrides,
});

describe("extractSubdomain", () => {
  it("extracts a valid subdomain ahead of the base domain", () => {
    expect(extractSubdomain("acme-corp.localhost", "localhost")).toBe("acme-corp");
    expect(extractSubdomain("acme-corp.outfiqe.com", "outfiqe.com")).toBe("acme-corp");
  });

  it("is case-insensitive on both the host and the base domain", () => {
    expect(extractSubdomain("Acme-Corp.LOCALHOST", "localhost")).toBe("acme-corp");
  });

  it("strips a port from the host before matching", () => {
    expect(extractSubdomain("acme-corp.localhost:4000", "localhost")).toBe("acme-corp");
  });

  it("returns null for the bare base domain with no subdomain", () => {
    expect(extractSubdomain("localhost", "localhost")).toBeNull();
    expect(extractSubdomain("localhost:4000", "localhost")).toBeNull();
  });

  it("returns null for a host that doesn't belong to the base domain at all", () => {
    expect(extractSubdomain("evil.example.com", "localhost")).toBeNull();
  });

  it("returns null for a reserved subdomain", () => {
    expect(extractSubdomain("www.localhost", "localhost")).toBeNull();
    expect(extractSubdomain("api.localhost", "localhost")).toBeNull();
  });

  it("returns null for a malformed subdomain label", () => {
    expect(extractSubdomain("-bad.localhost", "localhost")).toBeNull();
    expect(extractSubdomain("multi.level.localhost", "localhost")).toBeNull();
  });
});

describe("buildOrganizationAdminUrl", () => {
  it("uses the tenant's own subdomain for a non-platform organization", () => {
    expect(
      buildOrganizationAdminUrl(
        { subdomain: "daraz", isPlatformOrg: false },
        "/crm/invites/accept?token=abc123",
        "http://outfiqe.local:3000/admin",
        "outfiqe.local",
      ),
    ).toBe("http://daraz.outfiqe.local:3000/admin/crm/invites/accept?token=abc123");
  });

  it("keeps the bare admin url for the platform organization", () => {
    expect(
      buildOrganizationAdminUrl(
        { subdomain: "outfiqe", isPlatformOrg: true },
        "/crm",
        "http://outfiqe.local:3000/admin",
        "outfiqe.local",
      ),
    ).toBe("http://outfiqe.local:3000/admin/crm");
  });

  it("omits the port when the admin url doesn't have one", () => {
    expect(
      buildOrganizationAdminUrl(
        { subdomain: "daraz", isPlatformOrg: false },
        "/crm",
        "https://outfiqe.com/admin",
        "outfiqe.com",
      ),
    ).toBe("https://daraz.outfiqe.com/admin/crm");
  });

  it("never doubles the slash when the admin url has a trailing slash", () => {
    expect(
      buildOrganizationAdminUrl(
        { subdomain: "daraz", isPlatformOrg: false },
        "/crm",
        "https://outfiqe.com/admin/",
        "outfiqe.com",
      ),
    ).toBe("https://daraz.outfiqe.com/admin/crm");
  });

  it("never doubles the slash when the admin url has no path at all", () => {
    expect(
      buildOrganizationAdminUrl(
        { subdomain: "daraz", isPlatformOrg: false },
        "/crm",
        "https://outfiqe.com",
        "outfiqe.com",
      ),
    ).toBe("https://daraz.outfiqe.com/crm");
  });
});

describe("resolveTenantHostname", () => {
  it("prefers the forwarded host over the literal request hostname when present", () => {
    expect(resolveTenantHostname("everlane.outfiqe.com", "api.outfiqe.com")).toBe(
      "everlane.outfiqe.com",
    );
  });

  it("falls back to the request hostname when no forwarded host header was sent", () => {
    expect(resolveTenantHostname(undefined, "everlane.outfiqe.com")).toBe("everlane.outfiqe.com");
  });

  it("takes only the first entry of a comma-separated forwarded host chain", () => {
    expect(resolveTenantHostname("everlane.outfiqe.com, api.outfiqe.com", "api.outfiqe.com")).toBe(
      "everlane.outfiqe.com",
    );
  });

  it("falls back to the request hostname when the forwarded host header is blank", () => {
    expect(resolveTenantHostname("", "everlane.outfiqe.com")).toBe("everlane.outfiqe.com");
  });
});

describe("findUnselectablePermissionKeys", () => {
  const platformLikeOrganization = { linkedBrandId: null };
  const brandWorkspace = { linkedBrandId: "brand-1" };

  it("returns nothing when every key is a grantable catalog key", () => {
    expect(
      findUnselectablePermissionKeys(
        ["tickets:read", "deals:write", "reports:read"],
        platformLikeOrganization,
      ),
    ).toEqual([]);
  });

  it("flags SUPERADMIN-only and platform keys", () => {
    expect(
      findUnselectablePermissionKeys(
        ["tickets:read", "org:transfer_ownership", "platform:access"],
        platformLikeOrganization,
      ),
    ).toEqual(["org:transfer_ownership", "platform:access"]);
  });

  it("flags keys that aren't in the catalog at all", () => {
    expect(
      findUnselectablePermissionKeys(["tickets:read", "made:up"], platformLikeOrganization),
    ).toEqual(["made:up"]);
  });

  it("only allows brand permission keys in a brand workspace", () => {
    expect(findUnselectablePermissionKeys(["orders:handle"], platformLikeOrganization)).toEqual([
      "orders:handle",
    ]);
    expect(
      findUnselectablePermissionKeys(["orders:handle", "tickets:read"], brandWorkspace),
    ).toEqual([]);
  });

  it("never allows owner-only actions as keys in a brand workspace", () => {
    expect(
      findUnselectablePermissionKeys(
        ["withdrawals:request", "bank_accounts:manage", "staff:manage"],
        brandWorkspace,
      ),
    ).toEqual(["withdrawals:request", "bank_accounts:manage", "staff:manage"]);
  });
});

describe("canAccountRoleJoinByInvite", () => {
  it.each([UserRole.ADMIN, UserRole.TENANT_STAFF])(
    "lets a %s account join a platform workspace",
    (accountRole) => {
      expect(canAccountRoleJoinByInvite({ linkedBrandId: null }, accountRole)).toBe(true);
    },
  );

  it.each([UserRole.CUSTOMER, UserRole.RIDER, UserRole.BRAND_OWNER])(
    "keeps a %s account out of a platform workspace",
    (accountRole) => {
      expect(canAccountRoleJoinByInvite({ linkedBrandId: null }, accountRole)).toBe(false);
    },
  );

  it("lets only shopper accounts join a brand workspace by invite", () => {
    const brandWorkspace = { linkedBrandId: "brand-1" };

    expect(canAccountRoleJoinByInvite(brandWorkspace, UserRole.CUSTOMER)).toBe(true);
    for (const refusedRole of [
      UserRole.ADMIN,
      UserRole.TENANT_STAFF,
      UserRole.RIDER,
      UserRole.BRAND_OWNER,
    ]) {
      expect(canAccountRoleJoinByInvite(brandWorkspace, refusedRole)).toBe(false);
    }
  });
});

describe("canDeleteRole", () => {
  it("allows deleting a custom role with no members", () => {
    expect(canDeleteRole({ isBuiltIn: false }, 0)).toBe(true);
  });

  it("blocks deleting a custom role that still has members", () => {
    expect(canDeleteRole({ isBuiltIn: false }, 1)).toBe(false);
  });

  it("blocks deleting a built-in role regardless of member count", () => {
    expect(canDeleteRole({ isBuiltIn: true }, 0)).toBe(false);
  });
});

describe("toOrganizationWithViewerContext", () => {
  it("marks the viewer as super admin when their membership owns the org", () => {
    const result = toOrganizationWithViewerContext(
      organization,
      superAdminMembership,
      null,
      true,
      { advancedReports: true },
      null,
      false,
      false,
    );

    expect(result.viewerIsSuperAdmin).toBe(true);
    expect(result.viewerRoleName).toBe("Owner");
    expect(result.viewerPermissionKeys).toEqual(["tickets:read", "deals:write"]);
    expect(result.advancedFeaturesEnabled).toBe(true);
    expect(result.features).toEqual({ advancedReports: true });
    expect(result.pendingOwnershipTransfer).toBeNull();
    expect(result.activeImpersonation).toBeNull();
    expect(result.viewerIsImpersonating).toBe(false);
    expect(result.isAwaitingBrandOwner).toBe(false);
  });

  it("does not mark a non-owning membership as super admin and carries impersonation context", () => {
    const since = new Date("2026-02-01T00:00:00Z");
    const result = toOrganizationWithViewerContext(
      organization,
      { ...superAdminMembership, id: "mem-other" },
      null,
      false,
      {},
      { byName: "Staff Member", since, targetUserName: "Tenant Person" },
      false,
      false,
    );

    expect(result.viewerIsSuperAdmin).toBe(false);
    expect(result.activeImpersonation).toEqual({
      byName: "Staff Member",
      since,
      targetUserName: "Tenant Person",
    });
  });

  it("marks the viewer as impersonating when the auth principal carries an impersonation context", () => {
    const since = new Date("2026-02-01T00:00:00Z");
    const result = toOrganizationWithViewerContext(
      organization,
      superAdminMembership,
      null,
      true,
      {},
      { byName: "Staff Member", since, targetUserName: "Tenant Person" },
      true,
      false,
    );

    expect(result.viewerIsImpersonating).toBe(true);
  });
});

describe("toPendingOwnershipTransferSummary", () => {
  it("flattens the joined membership rows into a summary", () => {
    const request: OwnershipTransferJoinRow = {
      id: "transfer-1",
      organizationId: "org-1",
      fromMembershipId: "mem-super",
      toMembershipId: "mem-other",
      removeSenderMembershipOnAccept: true,
      expiresAt: new Date("2026-03-01T00:00:00Z"),
      acceptedAt: null,
      declinedAt: null,
      revokedAt: null,
      createdAt: new Date("2026-01-10T00:00:00Z"),
      toMembership: { userId: "user-2", user: { name: "Nadia" } },
      fromMembership: { user: { name: "Owen" } },
    };

    expect(toPendingOwnershipTransferSummary(request)).toEqual({
      id: "transfer-1",
      toMembershipId: "mem-other",
      toUserId: "user-2",
      toUserName: "Nadia",
      fromUserName: "Owen",
      removeSenderMembershipOnAccept: true,
      expiresAt: new Date("2026-03-01T00:00:00Z"),
    });
  });
});

describe("toMembershipSummary", () => {
  const membershipRow: MembershipJoinRow = {
    id: "mem-super",
    userId: "user-1",
    roleId: "role-1",
    status: MembershipStatus.ACTIVE,
    createdAt: new Date("2026-01-01T00:00:00Z"),
    user: { name: "Owen", email: "owen@acme.test" },
    role: { name: "Owner" },
  };

  it("marks the row as super admin when it matches the org's super-admin membership", () => {
    expect(toMembershipSummary(membershipRow, "mem-super").isSuperAdmin).toBe(true);
  });

  it("is not super admin for a different membership or when the org has none", () => {
    expect(toMembershipSummary(membershipRow, "mem-other").isSuperAdmin).toBe(false);
    expect(toMembershipSummary(membershipRow, null).isSuperAdmin).toBe(false);
  });
});

describe("toMyWorkspaceSummary", () => {
  const workspaceRow = (linkedBrandId: string | null): MyWorkspaceJoinRow => ({
    organization: { id: "org-1", name: "Acme", subdomain: "acme", linkedBrandId },
  });

  it("flattens the organization and flags a workspace linked to a brand", () => {
    expect(toMyWorkspaceSummary(workspaceRow("brand-1"))).toEqual({
      id: "org-1",
      name: "Acme",
      subdomain: "acme",
      isBrandWorkspace: true,
    });
  });

  it("does not flag an organization without a linked brand", () => {
    expect(toMyWorkspaceSummary(workspaceRow(null)).isBrandWorkspace).toBe(false);
  });
});

describe("toInviteSummary", () => {
  it("reports ACCEPTED once the invite has been accepted", () => {
    expect(toInviteSummary(inviteRecord({ acceptedAt: new Date() })).status).toBe("ACCEPTED");
  });

  it("reports REVOKED when revoked and not yet accepted", () => {
    expect(toInviteSummary(inviteRecord({ revokedAt: new Date() })).status).toBe("REVOKED");
  });

  it("reports EXPIRED when the expiry has passed", () => {
    expect(
      toInviteSummary(inviteRecord({ expiresAt: new Date(Date.now() - AN_HOUR_MS) })).status,
    ).toBe("EXPIRED");
  });

  it("reports PENDING for a live, untouched invite", () => {
    const summary = toInviteSummary(inviteRecord({}));
    expect(summary.status).toBe("PENDING");
    expect(summary.roleName).toBe("Support");
  });
});

describe("resolveSeatLimit", () => {
  const noTrial = { trialEndsAt: null, trialStaffSeats: null };
  const brandWorkspace = { linkedBrandId: "brand-1", ...noTrial };
  const platformStaffOrganization = { linkedBrandId: null, ...noTrial };
  const runningTrial = { trialEndsAt: new Date(Date.now() + AN_HOUR_MS) };
  const endedTrial = { trialEndsAt: new Date(Date.now() - AN_HOUR_MS) };

  const paidSubscription = {
    seats: 5,
    status: SubscriptionStatus.ACTIVE,
    currentPeriodEnd: new Date(Date.now() + AN_HOUR_MS),
  };

  it("uses the seats of a subscription within its paid period", () => {
    expect(resolveSeatLimit(brandWorkspace, paidSubscription)).toBe(5);
    expect(resolveSeatLimit(platformStaffOrganization, paidSubscription)).toBe(5);
    expect(
      resolveSeatLimit(
        { ...brandWorkspace, ...runningTrial, trialStaffSeats: 9 },
        paidSubscription,
      ),
    ).toBe(5);
  });

  it("gives a brand workspace no extra seats for a subscription that is unpaid or has ended", () => {
    const endedAt = new Date(Date.now() - AN_HOUR_MS);
    const unpaidSubscriptions = [
      { ...paidSubscription, status: SubscriptionStatus.TRIALING },
      { ...paidSubscription, status: SubscriptionStatus.PAST_DUE },
      { ...paidSubscription, status: SubscriptionStatus.CANCELED },
      { ...paidSubscription, currentPeriodEnd: endedAt },
    ];
    for (const unpaidSubscription of unpaidSubscriptions) {
      expect(resolveSeatLimit(brandWorkspace, unpaidSubscription)).toBe(2);
    }
  });

  it("keeps the trial's seats while a started checkout is unpaid", () => {
    expect(
      resolveSeatLimit(
        { ...brandWorkspace, ...runningTrial, trialStaffSeats: 5 },
        { ...paidSubscription, seats: 50, status: SubscriptionStatus.TRIALING },
      ),
    ).toBe(6);
  });

  it("gives a brand workspace without a subscription the owner plus the free staff seat", () => {
    expect(resolveSeatLimit(brandWorkspace, null)).toBe(2);
  });

  it("gives a brand workspace on a granted trial the owner plus the trial's staff seats", () => {
    expect(resolveSeatLimit({ ...brandWorkspace, ...runningTrial, trialStaffSeats: 5 }, null)).toBe(
      6,
    );
  });

  it("keeps the free staff seat on a running trial that granted no staff seats", () => {
    expect(resolveSeatLimit({ ...brandWorkspace, ...runningTrial }, null)).toBe(2);
  });

  it("returns a brand workspace to the free tier once its trial has ended", () => {
    expect(resolveSeatLimit({ ...brandWorkspace, ...endedTrial, trialStaffSeats: 5 }, null)).toBe(
      2,
    );
  });

  it("leaves an organization that is not linked to a brand unlimited without a subscription", () => {
    expect(resolveSeatLimit(platformStaffOrganization, null)).toBeNull();
    expect(
      resolveSeatLimit({ ...platformStaffOrganization, ...runningTrial, trialStaffSeats: 5 }, null),
    ).toBeNull();
  });
});

describe("deriveOwnerHandoff", () => {
  const now = new Date("2026-12-19T00:00:00Z");
  const liveTransfer: LatestOwnershipTransferState = {
    acceptedAt: null,
    declinedAt: null,
    revokedAt: null,
    expiresAt: new Date(now.getTime() + AN_HOUR_MS),
    recipientName: "Brand Owner",
  };
  const stuckBrandWorkspace = {
    linkedBrandId: "brand-1",
    headUserRole: UserRole.ADMIN,
    latestTransfer: null,
    now,
  };

  it("needs no hand-off when the workspace is not linked to a brand", () => {
    expect(deriveOwnerHandoff({ ...stuckBrandWorkspace, linkedBrandId: null })).toBeNull();
  });

  it.each([UserRole.BRAND_OWNER, UserRole.TENANT_STAFF, UserRole.CUSTOMER, null])(
    "needs no hand-off when the workspace head is %s",
    (headUserRole) => {
      expect(deriveOwnerHandoff({ ...stuckBrandWorkspace, headUserRole })).toBeNull();
    },
  );

  it("reports no owner invited when no transfer was ever sent", () => {
    expect(deriveOwnerHandoff(stuckBrandWorkspace)).toEqual({
      status: OWNER_HANDOFF_STATUS.NO_OWNER_INVITED,
      expiresAt: null,
      ownerName: null,
    });
  });

  it("reports awaiting owner for a live transfer", () => {
    expect(deriveOwnerHandoff({ ...stuckBrandWorkspace, latestTransfer: liveTransfer })).toEqual({
      status: OWNER_HANDOFF_STATUS.AWAITING_OWNER,
      expiresAt: liveTransfer.expiresAt,
      ownerName: "Brand Owner",
    });
  });

  it.each([
    ["expired", { expiresAt: new Date(now.getTime() - 1) }],
    ["expiring right now", { expiresAt: now }],
    ["declined", { declinedAt: now }],
    ["revoked", { revokedAt: now }],
  ])("reports hand-off expired for a transfer that is %s", (_label, change) => {
    expect(
      deriveOwnerHandoff({
        ...stuckBrandWorkspace,
        latestTransfer: { ...liveTransfer, ...change },
      }),
    ).toEqual({
      status: OWNER_HANDOFF_STATUS.HANDOFF_EXPIRED,
      expiresAt: null,
      ownerName: "Brand Owner",
    });
  });
});

describe("isAwaitingBrandOwner", () => {
  it("is true for a brand-linked workspace headed by a platform admin account", () => {
    expect(isAwaitingBrandOwner({ linkedBrandId: "brand-1", headUserRole: UserRole.ADMIN })).toBe(
      true,
    );
  });

  it("is false once the head is the brand owner", () => {
    expect(
      isAwaitingBrandOwner({ linkedBrandId: "brand-1", headUserRole: UserRole.BRAND_OWNER }),
    ).toBe(false);
  });

  it("is false for a workspace that is not linked to a brand", () => {
    expect(isAwaitingBrandOwner({ linkedBrandId: null, headUserRole: UserRole.ADMIN })).toBe(false);
  });

  it("is false when the workspace has no head yet", () => {
    expect(isAwaitingBrandOwner({ linkedBrandId: "brand-1", headUserRole: null })).toBe(false);
  });
});

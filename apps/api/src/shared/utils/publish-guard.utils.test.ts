import { addDays } from "date-fns/addDays";
import { subDays } from "date-fns/subDays";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { AccountStatus, CreatorStatus, UserRole } from "#generated/prisma/enums.js";
import { POLICY_AUDIENCE } from "#modules/policies/policy.constants.js";
import type { UserRecord } from "#modules/users/user.types.js";

import { requireCanPublish } from "./publish-guard.utils.js";

const { findById, listPendingDocuments } = vi.hoisted(() => ({
  findById: vi.fn(),
  listPendingDocuments: vi.fn(),
}));

vi.mock("#modules/users/user.repository.js", () => ({ userRepository: { findById } }));
vi.mock("#modules/policies/acceptance.service.js", () => ({
  policyAcceptanceService: { listPendingDocuments },
}));
vi.mock("#modules/commissions/commission.repository.js", () => ({ commissionRepository: {} }));
vi.mock("#modules/outfit-offers/outfit-offer.repository.js", () => ({
  outfitOfferRepository: {},
}));

const USER_ID = "user-id";
const NOW = new Date("2026-12-19T00:00:00.000Z");

const aUser = (overrides: Partial<UserRecord> = {}): UserRecord => ({
  id: USER_ID,
  email: "member@example.com",
  name: "Member",
  handle: "member",
  phone: null,
  avatarUrl: null,
  avatarImageAssetId: null,
  passwordHash: null,
  role: UserRole.CUSTOMER,
  isCreator: false,
  creatorStatus: CreatorStatus.NONE,
  creatorApprovedAt: null,
  heightCm: null,
  showHeight: false,
  emailVerified: true,
  followerCount: 0,
  followingCount: 0,
  tagCounterfeitFlagCount: 0,
  contentFlagCount: 0,
  hideFromLeaderboards: false,
  handleChangedAt: null,
  lastSeenAt: null,
  accountStatus: AccountStatus.ACTIVE,
  suspendedAt: null,
  suspendedBy: null,
  suspensionReason: null,
  suspensionExpiresAt: null,
  postingRestrictedUntil: null,
  museEligibilityNotifiedAt: null,
  createdAt: subDays(NOW, 30),
  updatedAt: NOW,
  ...overrides,
});

const rejectionOf = () =>
  requireCanPublish(USER_ID, NOW).then(
    () => null,
    (error: unknown) => error,
  );

beforeEach(() => {
  vi.clearAllMocks();
  findById.mockResolvedValue(aUser());
  listPendingDocuments.mockResolvedValue([]);
});

describe("requireCanPublish", () => {
  it("lets a verified member through and reports they are not a muse", async () => {
    const publisher = await requireCanPublish(USER_ID, NOW);

    expect(publisher.isApprovedMuse).toBe(false);
    expect(publisher.user.id).toBe(USER_ID);
  });

  it("recognises an approved muse", async () => {
    findById.mockResolvedValue(aUser({ isCreator: true, creatorStatus: CreatorStatus.APPROVED }));

    const publisher = await requireCanPublish(USER_ID, NOW);

    expect(publisher.isApprovedMuse).toBe(true);
  });

  it("refuses an unknown account", async () => {
    findById.mockResolvedValue(null);

    expect(await rejectionOf()).toMatchObject({ code: "ACCOUNT_NOT_ACTIVE" });
  });

  it.each([UserRole.ADMIN, UserRole.BRAND_OWNER, UserRole.TENANT_STAFF, UserRole.RIDER])(
    "refuses a %s account",
    async (role) => {
      findById.mockResolvedValue(aUser({ role }));

      expect(await rejectionOf()).toMatchObject({ code: "ONLY_SHOPPERS_CAN_POST" });
    },
  );

  it("refuses an account that is not active", async () => {
    findById.mockResolvedValue(aUser({ accountStatus: AccountStatus.SUSPENDED }));

    expect(await rejectionOf()).toMatchObject({ code: "ACCOUNT_NOT_ACTIVE" });
  });

  it("refuses an unverified email", async () => {
    findById.mockResolvedValue(aUser({ emailVerified: false }));

    expect(await rejectionOf()).toMatchObject({ code: "EMAIL_NOT_VERIFIED", status: 403 });
  });

  it("refuses while a posting restriction is active and says when it ends", async () => {
    const restrictedUntil = addDays(NOW, 3);
    findById.mockResolvedValue(aUser({ postingRestrictedUntil: restrictedUntil }));

    expect(await rejectionOf()).toMatchObject({
      code: "POSTING_RESTRICTED",
      details: { restrictedUntil: restrictedUntil.toISOString() },
    });
  });

  it("allows posting again once the restriction has lapsed", async () => {
    findById.mockResolvedValue(aUser({ postingRestrictedUntil: subDays(NOW, 1) }));

    expect(await rejectionOf()).toBeNull();
  });

  it("asks a member to have accepted the terms and community guidelines", async () => {
    await requireCanPublish(USER_ID, NOW);

    expect(listPendingDocuments).toHaveBeenCalledWith(
      { userId: USER_ID, role: UserRole.CUSTOMER },
      [POLICY_AUDIENCE.USER, POLICY_AUDIENCE.COMMUNITY],
    );
  });

  it("also asks a muse to have accepted the creator terms", async () => {
    findById.mockResolvedValue(aUser({ isCreator: true, creatorStatus: CreatorStatus.APPROVED }));

    await requireCanPublish(USER_ID, NOW);

    expect(listPendingDocuments).toHaveBeenCalledWith(
      { userId: USER_ID, role: UserRole.CUSTOMER },
      [POLICY_AUDIENCE.USER, POLICY_AUDIENCE.COMMUNITY, POLICY_AUDIENCE.CREATOR],
    );
  });

  it("refuses with the pending documents when an agreement is outstanding", async () => {
    const pendingDocument = { documentType: "COMMUNITY_GUIDELINES", versionId: "version-1" };
    listPendingDocuments.mockResolvedValue([pendingDocument]);

    expect(await rejectionOf()).toMatchObject({
      code: "AGREEMENT_REQUIRED",
      status: 403,
      details: { pendingDocuments: [pendingDocument] },
    });
  });
});

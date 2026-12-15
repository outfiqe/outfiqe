import { randomUUID } from "node:crypto";

import request from "supertest";
import { describe, expect, it } from "vitest";

import { prisma } from "#db/prisma.js";
import { CommissionScope } from "#generated/prisma/enums.js";
import { PLATFORM_AUDIT_ACTION } from "#modules/platform-audit/platform-audit.constants.js";
import { createRoleLimitedStaffSession } from "#test/integration/auth-helpers.js";
import { createAdminSession, grantPlatformPermissions } from "#test/integration/auth-helpers.js";
import { UNRELATED_PLATFORM_PERMISSION_KEY } from "#test/integration/crm-fixtures.js";
import { testApp } from "#test/integration/test-app.js";
import { createUser, grantAvailableCommission } from "#test/integration/withdraw-fixtures.js";

import { commissionRepository } from "./commission.repository.js";

const HIGH_PRICE_FLOOR = 50_000_000;
const HIGH_PRICE_SPREAD = 1_000_000_000;
const BUILD_TIER_BAND_WIDTH = 10;

const uniqueHighPrice = () => HIGH_PRICE_FLOOR + Math.floor(Math.random() * HIGH_PRICE_SPREAD);

const createCommissionsAdmin = async () => {
  const admin = await createAdminSession();
  await grantPlatformPermissions(admin.userId, "platform:commissions:manage");
  return admin;
};

const validTierBody = () => ({
  minPrice: 0,
  maxPrice: 5_000,
  amount: 100,
});

describe("POST /api/commissions/tiers", () => {
  it("creates a commission tier for a platform staffer with platform:commissions:manage", async () => {
    const { authHeader } = await createCommissionsAdmin();

    const response = await request(testApp)
      .post("/api/commissions/tiers")
      .set("Authorization", authHeader)
      .send(validTierBody());

    expect(response.status).toBe(201);
    expect(response.body.data.amount).toBe(100);
  });

  it("blocks a platform staffer without platform:commissions:manage", async () => {
    const { authHeader } = await createRoleLimitedStaffSession(UNRELATED_PLATFORM_PERMISSION_KEY);

    const response = await request(testApp)
      .post("/api/commissions/tiers")
      .set("Authorization", authHeader)
      .send(validTierBody());

    expect(response.status).toBe(403);
  });
});

describe("commission tier scope", () => {
  const createBuildTier = (minPrice: number) =>
    prisma.commissionTier.create({
      data: {
        scope: CommissionScope.OUTFIT_BUILD,
        minPrice,
        maxPrice: minPrice + BUILD_TIER_BAND_WIDTH,
        amount: 999,
      },
    });

  it("never lets a Build tier set a Creator Look commission", async () => {
    const minPrice = uniqueHighPrice();
    const buildTier = await createBuildTier(minPrice);
    const priceInsideBuildTier = minPrice + 1;

    const creatorLookTier = await commissionRepository.findTierForPrice(
      priceInsideBuildTier,
      CommissionScope.CREATOR_LOOK,
    );
    const outfitBuildTier = await commissionRepository.findTierForPrice(
      priceInsideBuildTier,
      CommissionScope.OUTFIT_BUILD,
    );

    expect(creatorLookTier?.id).not.toBe(buildTier.id);
    expect(outfitBuildTier?.id).toBe(buildTier.id);
  });

  it("keeps Build tiers out of the Creator Look tier screen and its edit and delete routes", async () => {
    const { authHeader } = await createCommissionsAdmin();
    const buildTier = await createBuildTier(uniqueHighPrice());

    const list = await request(testApp)
      .get("/api/commissions/tiers")
      .set("Authorization", authHeader);
    expect(list.status).toBe(200);
    expect(list.body.data.map((tier: { id: string }) => tier.id)).not.toContain(buildTier.id);

    const update = await request(testApp)
      .patch(`/api/commissions/tiers/${buildTier.id}`)
      .set("Authorization", authHeader)
      .send({ amount: 1 });
    expect(update.status).toBe(404);

    const remove = await request(testApp)
      .delete(`/api/commissions/tiers/${buildTier.id}`)
      .set("Authorization", authHeader);
    expect(remove.status).toBe(404);
  });

  it("creates tiers from the Creator Look screen as Creator Look tiers", async () => {
    const { authHeader } = await createCommissionsAdmin();

    const response = await request(testApp)
      .post("/api/commissions/tiers")
      .set("Authorization", authHeader)
      .send(validTierBody());

    const stored = await prisma.commissionTier.findUniqueOrThrow({
      where: { id: response.body.data.id },
    });
    expect(stored.scope).toBe(CommissionScope.CREATOR_LOOK);
  });
});

describe("the Build commission tier screen", () => {
  const BUILD_SCOPE_QUERY = `?scope=${CommissionScope.OUTFIT_BUILD}`;

  it("creates, edits and removes Build tiers, and keeps a change history with before and after", async () => {
    const { authHeader } = await createCommissionsAdmin();
    const minPrice = uniqueHighPrice();

    const created = await request(testApp)
      .post(`/api/commissions/tiers${BUILD_SCOPE_QUERY}`)
      .set("Authorization", authHeader)
      .send({ minPrice, maxPrice: minPrice + BUILD_TIER_BAND_WIDTH, amount: 40 });
    const tierId = created.body.data.id;
    const updated = await request(testApp)
      .patch(`/api/commissions/tiers/${tierId}${BUILD_SCOPE_QUERY}`)
      .set("Authorization", authHeader)
      .send({ amount: 55 });
    const removed = await request(testApp)
      .delete(`/api/commissions/tiers/${tierId}${BUILD_SCOPE_QUERY}`)
      .set("Authorization", authHeader);
    const history = await request(testApp)
      .get(`/api/commissions/tiers/history${BUILD_SCOPE_QUERY}`)
      .set("Authorization", authHeader);

    expect(created.status).toBe(201);
    expect(created.body.data.scope).toBe(CommissionScope.OUTFIT_BUILD);
    expect(updated.status).toBe(200);
    expect(removed.status).toBe(200);
    type TierChange = {
      action: string;
      before: { id: string; amount: number } | null;
      after: { id: string; amount: number } | null;
    };
    const changesToThisTier: TierChange[] = history.body.data.items.filter(
      (change: TierChange) => (change.before ?? change.after)?.id === tierId,
    );
    const changeFor = (action: string) =>
      changesToThisTier.find((change) => change.action === action);
    expect(changesToThisTier).toHaveLength(3);
    const creation = changeFor(PLATFORM_AUDIT_ACTION.COMMISSION_TIER_CREATED);
    const edit = changeFor(PLATFORM_AUDIT_ACTION.COMMISSION_TIER_UPDATED);
    const deletion = changeFor(PLATFORM_AUDIT_ACTION.COMMISSION_TIER_DELETED);
    expect(creation?.before).toBeNull();
    expect(creation?.after?.amount).toBe(40);
    expect(edit?.before?.amount).toBe(40);
    expect(edit?.after?.amount).toBe(55);
    expect(deletion?.after).toBeNull();
  });

  it("warns about tiers whose price ranges overlap", async () => {
    const { authHeader } = await createCommissionsAdmin();
    const minPrice = uniqueHighPrice();
    const first = await prisma.commissionTier.create({
      data: {
        scope: CommissionScope.OUTFIT_BUILD,
        minPrice,
        maxPrice: minPrice + BUILD_TIER_BAND_WIDTH,
        amount: 10,
      },
    });
    const second = await prisma.commissionTier.create({
      data: {
        scope: CommissionScope.OUTFIT_BUILD,
        minPrice: minPrice + 1,
        maxPrice: minPrice + BUILD_TIER_BAND_WIDTH + 1,
        amount: 20,
      },
    });

    const list = await request(testApp)
      .get(`/api/commissions/tiers${BUILD_SCOPE_QUERY}`)
      .set("Authorization", authHeader);

    const firstView = list.body.data.find((tier: { id: string }) => tier.id === first.id);
    expect(firstView.overlapsWithTierIds).toContain(second.id);
  });

  it("answers what commission a price would earn", async () => {
    const { authHeader } = await createCommissionsAdmin();
    const minPrice = uniqueHighPrice();
    const tier = await prisma.commissionTier.create({
      data: {
        scope: CommissionScope.OUTFIT_BUILD,
        minPrice,
        maxPrice: minPrice + BUILD_TIER_BAND_WIDTH,
        amount: 77,
      },
    });

    const response = await request(testApp)
      .get(`/api/commissions/tiers/price-test${BUILD_SCOPE_QUERY}&price=${minPrice + 1}`)
      .set("Authorization", authHeader);

    expect(response.status).toBe(200);
    expect(response.body.data).toEqual({ price: minPrice + 1, tierId: tier.id, amount: 77 });
  });
});

describe("commission review mutations", () => {
  it("blocks approve, void, and mark-paid for a platform staffer without platform:commissions:manage", async () => {
    const { authHeader } = await createRoleLimitedStaffSession(UNRELATED_PLATFORM_PERMISSION_KEY);
    const commissionId = randomUUID();

    const approve = await request(testApp)
      .post(`/api/commissions/${commissionId}/approve`)
      .set("Authorization", authHeader);
    expect(approve.status).toBe(403);

    const voidResponse = await request(testApp)
      .post(`/api/commissions/${commissionId}/void`)
      .set("Authorization", authHeader)
      .send({ reason: "Duplicate entry." });
    expect(voidResponse.status).toBe(403);

    const markPaid = await request(testApp)
      .post(`/api/commissions/${commissionId}/mark-paid`)
      .set("Authorization", authHeader);
    expect(markPaid.status).toBe(403);
  });

  it("lets a staffer with platform:commissions:manage reach the underlying business logic", async () => {
    const { authHeader } = await createCommissionsAdmin();
    const commissionId = randomUUID();

    const approve = await request(testApp)
      .post(`/api/commissions/${commissionId}/approve`)
      .set("Authorization", authHeader);
    expect(approve.status).toBe(409);
    expect(approve.body.code).toBe("INVALID_TRANSITION");
  });
});

describe("holding and releasing a commission", () => {
  it("writes each hold and release to the platform audit log with the reason", async () => {
    const { authHeader, userId: adminId } = await createCommissionsAdmin();
    const creator = await createUser();
    const commission = await grantAvailableCommission(creator.id, 500);

    const hold = await request(testApp)
      .post(`/api/commissions/${commission.id}/hold`)
      .set("Authorization", authHeader)
      .send({ reason: "Suspected self-purchase" });
    expect(hold.status).toBe(200);

    const heldEntry = await prisma.platformAuditLog.findFirstOrThrow({
      where: { action: PLATFORM_AUDIT_ACTION.COMMISSION_HELD, targetId: commission.id },
    });
    expect(heldEntry.actorUserId).toBe(adminId);
    expect(heldEntry.metadata).toMatchObject({ reason: "Suspected self-purchase" });

    const release = await request(testApp)
      .post(`/api/commissions/${commission.id}/release`)
      .set("Authorization", authHeader);
    expect(release.status).toBe(200);

    const releasedEntry = await prisma.platformAuditLog.findFirstOrThrow({
      where: { action: PLATFORM_AUDIT_ACTION.COMMISSION_RELEASED, targetId: commission.id },
    });
    expect(releasedEntry.actorUserId).toBe(adminId);
  });

  it("writes no audit entry when the hold is refused", async () => {
    const { authHeader } = await createCommissionsAdmin();
    const commissionId = randomUUID();

    const hold = await request(testApp)
      .post(`/api/commissions/${commissionId}/hold`)
      .set("Authorization", authHeader)
      .send({ reason: "Nothing to hold" });

    expect(hold.status).toBe(409);
    expect(await prisma.platformAuditLog.count({ where: { targetId: commissionId } })).toBe(0);
  });
});

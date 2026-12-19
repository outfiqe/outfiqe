import { randomUUID } from "node:crypto";

import request from "supertest";
import { describe, expect, it, vi } from "vitest";

import { prisma } from "#db/prisma.js";
import { DomainEvents, eventBus } from "#events/event-bus.js";
import {
  AccountStatus,
  CreatorStatus,
  LookDiscoveryStatus,
  UserRole,
} from "#generated/prisma/enums.js";
import { generateTokenpair } from "#lib/generate-token-pair.utils.js";
import { grantPlatformStaffMembership } from "#test/integration/crm-fixtures.js";
import { testApp } from "#test/integration/test-app.js";
import { uniquePhone } from "#test/integration/unique-values.js";

const createApprovedCreator = async (
  name: string,
  handle: string,
  overrides: { heightCm?: number; showHeight?: boolean } = {},
) =>
  prisma.user.create({
    data: {
      email: `${handle}-${randomUUID()}@outfiqe.test`,
      name,
      handle: `${handle}-${randomUUID().slice(0, 6)}`,
      phone: uniquePhone(),
      passwordHash: "not-used-in-tests",
      isCreator: true,
      creatorStatus: CreatorStatus.APPROVED,
      ...overrides,
    },
  });

const createPlainUser = async (name: string, handle: string) =>
  prisma.user.create({
    data: {
      email: `${handle}-${randomUUID()}@outfiqe.test`,
      name,
      handle: `${handle}-${randomUUID().slice(0, 6)}`,
      phone: uniquePhone(),
      passwordHash: "not-used-in-tests",
    },
  });

const createUserWithRole = async (name: string, handle: string, role: UserRole) =>
  prisma.user.create({
    data: {
      email: `${handle}-${randomUUID()}@outfiqe.test`,
      name,
      handle: `${handle}-${randomUUID().slice(0, 6)}`,
      phone: uniquePhone(),
      passwordHash: "not-used-in-tests",
      role,
    },
  });

const createPendingCreator = async (name: string, handle: string) =>
  prisma.user.create({
    data: {
      email: `${handle}-${randomUUID()}@outfiqe.test`,
      name,
      handle: `${handle}-${randomUUID().slice(0, 6)}`,
      phone: uniquePhone(),
      passwordHash: "not-used-in-tests",
      creatorStatus: CreatorStatus.PENDING,
    },
  });

const authHeaderFor = (userId: string, role: UserRole = UserRole.CUSTOMER) => {
  const { accessToken } = generateTokenpair({ sub: userId, role });
  return `Bearer ${accessToken}`;
};

const adminAuthHeaderFor = (userId: string) => authHeaderFor(userId, UserRole.ADMIN);

const createAdmin = async (name: string, handle: string) => {
  const admin = await createPlainUser(name, handle);
  await grantPlatformStaffMembership(admin.id);
  return admin;
};

describe("GET /api/creators/autocomplete", () => {
  it("returns approved muses ranked by name/handle match", async () => {
    await createApprovedCreator("Ava Martinez", "ava-martinez");
    await createApprovedCreator("Noah Chen", "noah-chen");

    const response = await request(testApp)
      .get("/api/creators/autocomplete")
      .query({ q: "Ava Martinez" });

    expect(response.status).toBe(200);
    expect(response.body.data.length).toBeGreaterThan(0);
    expect(response.body.data[0]).toMatchObject({ name: "Ava Martinez" });
    expect(response.body.data[0]).toHaveProperty("userId");
    expect(response.body.data[0]).toHaveProperty("handle");
    expect(response.body.data[0]).toHaveProperty("followerCount");
  });

  it("excludes users who aren't approved muses", async () => {
    await prisma.user.create({
      data: {
        email: `pending-${randomUUID()}@outfiqe.test`,
        name: "Pending Muse",
        handle: `pending-creator-${randomUUID().slice(0, 6)}`,
        phone: uniquePhone(),
        passwordHash: "not-used-in-tests",
        isCreator: false,
        creatorStatus: CreatorStatus.PENDING,
      },
    });

    const response = await request(testApp)
      .get("/api/creators/autocomplete")
      .query({ q: "Pending Muse" });

    expect(response.status).toBe(200);
    expect(response.body.data).toHaveLength(0);
  });

  it("returns an empty list for no match instead of erroring", async () => {
    const response = await request(testApp)
      .get("/api/creators/autocomplete")
      .query({ q: "zzznonexistentcreatorzzz" });

    expect(response.status).toBe(200);
    expect(response.body.data).toEqual([]);
  });

  it("rejects an empty query", async () => {
    const response = await request(testApp).get("/api/creators/autocomplete").query({ q: "" });

    expect(response.status).toBe(422);
  });
});

describe("PATCH /api/creators/me", () => {
  it("updates the muse's height and show-height preference", async () => {
    const creator = await createApprovedCreator("Height Setter", "height-setter");

    const response = await request(testApp)
      .patch("/api/creators/me")
      .set("Authorization", authHeaderFor(creator.id))
      .send({ heightCm: 178, showHeight: true });

    expect(response.status).toBe(200);
    expect(response.body.data).toMatchObject({ heightCm: 178, showHeight: true });

    const stored = await prisma.user.findUniqueOrThrow({ where: { id: creator.id } });
    expect(stored.heightCm).toBe(178);
    expect(stored.showHeight).toBe(true);
  });

  it("rejects a height outside the allowed range", async () => {
    const creator = await createApprovedCreator("Height Rejector", "height-rejector");

    const response = await request(testApp)
      .patch("/api/creators/me")
      .set("Authorization", authHeaderFor(creator.id))
      .send({ heightCm: 400 });

    expect(response.status).toBe(422);
  });

  it("requires authentication", async () => {
    const response = await request(testApp)
      .patch("/api/creators/me")
      .send({ heightCm: 178, showHeight: true });

    expect(response.status).toBe(401);
  });
});

describe("PATCH /api/creators/me — username change", () => {
  it("updates the handle and records when it changed", async () => {
    const creator = await createApprovedCreator("Handle Changer", "handle-changer");
    const nextHandle = `freshhandle${randomUUID().slice(0, 8)}`;

    const response = await request(testApp)
      .patch("/api/creators/me")
      .set("Authorization", authHeaderFor(creator.id))
      .send({ handle: nextHandle });

    expect(response.status).toBe(200);
    expect(response.body.data.handle).toBe(nextHandle);

    const stored = await prisma.user.findUniqueOrThrow({ where: { id: creator.id } });
    expect(stored.handle).toBe(nextHandle);
    expect(stored.handleChangedAt).not.toBeNull();
  });

  it("rejects a handle already taken by another account", async () => {
    const owner = await createApprovedCreator("Handle Owner", "handle-owner");
    const challenger = await createApprovedCreator("Handle Challenger", "handle-challenger");
    const takenHandle = `takenhandle${randomUUID().slice(0, 6)}`;
    await prisma.user.update({ where: { id: owner.id }, data: { handle: takenHandle } });

    const response = await request(testApp)
      .patch("/api/creators/me")
      .set("Authorization", authHeaderFor(challenger.id))
      .send({ handle: takenHandle });

    expect(response.status).toBe(409);
    expect(response.body.code).toBe("HANDLE_TAKEN");
  });

  it("rejects an invalid or reserved handle", async () => {
    const creator = await createApprovedCreator("Format Rejector", "format-rejector");

    const invalidFormat = await request(testApp)
      .patch("/api/creators/me")
      .set("Authorization", authHeaderFor(creator.id))
      .send({ handle: "no spaces" });
    expect(invalidFormat.status).toBe(422);

    const reserved = await request(testApp)
      .patch("/api/creators/me")
      .set("Authorization", authHeaderFor(creator.id))
      .send({ handle: "admin" });
    expect(reserved.status).toBe(422);
  });

  it("blocks a second change within the 14-day cooldown", async () => {
    const creator = await createApprovedCreator("Cooldown Tester", "cooldown-tester");
    await prisma.user.update({
      where: { id: creator.id },
      data: { handleChangedAt: new Date() },
    });

    const response = await request(testApp)
      .patch("/api/creators/me")
      .set("Authorization", authHeaderFor(creator.id))
      .send({ handle: `nexthandle${randomUUID().slice(0, 6)}` });

    expect(response.status).toBe(409);
    expect(response.body.code).toBe("HANDLE_CHANGE_COOLING_DOWN");
  });

  it("lets other fields save during the cooldown when the handle is unchanged", async () => {
    const creator = await createApprovedCreator("Same Handle Saver", "same-handle-saver");
    const currentHandle = `samehandle${randomUUID().slice(0, 6)}`;
    await prisma.user.update({
      where: { id: creator.id },
      data: { handle: currentHandle, handleChangedAt: new Date() },
    });

    const response = await request(testApp)
      .patch("/api/creators/me")
      .set("Authorization", authHeaderFor(creator.id))
      .send({ handle: currentHandle, heightCm: 170 });

    expect(response.status).toBe(200);
    const stored = await prisma.user.findUniqueOrThrow({ where: { id: creator.id } });
    expect(stored.heightCm).toBe(170);
  });

  it("lets exactly one of two concurrent claims on the same free handle win", async () => {
    const first = await createApprovedCreator("Race First", "race-first");
    const second = await createApprovedCreator("Race Second", "race-second");
    const contestedHandle = `contested${randomUUID().slice(0, 8)}`;

    const [firstResponse, secondResponse] = await Promise.all([
      request(testApp)
        .patch("/api/creators/me")
        .set("Authorization", authHeaderFor(first.id))
        .send({ handle: contestedHandle }),
      request(testApp)
        .patch("/api/creators/me")
        .set("Authorization", authHeaderFor(second.id))
        .send({ handle: contestedHandle }),
    ]);

    const statuses = [firstResponse.status, secondResponse.status].sort();
    expect(statuses).toEqual([200, 409]);

    const owners = await prisma.user.count({ where: { handle: contestedHandle } });
    expect(owners).toBe(1);
  });
});

describe("GET /api/creators/by-handle/:handle", () => {
  it("hides height from other viewers when the muse has not opted in", async () => {
    const creator = await createApprovedCreator("Hidden Height", "hidden-height", {
      heightCm: 165,
      showHeight: false,
    });
    const viewer = await createApprovedCreator("Some Viewer", "some-viewer");

    const response = await request(testApp)
      .get(`/api/creators/by-handle/${creator.handle}`)
      .set("Authorization", authHeaderFor(viewer.id));

    expect(response.status).toBe(200);
    expect(response.body.data.heightCm).toBeNull();
    expect(response.body.data.showHeight).toBe(false);
  });

  it("shows height to other viewers when the muse has opted in", async () => {
    const creator = await createApprovedCreator("Shown Height", "shown-height", {
      heightCm: 172,
      showHeight: true,
    });

    const response = await request(testApp).get(`/api/creators/by-handle/${creator.handle}`);

    expect(response.status).toBe(200);
    expect(response.body.data.heightCm).toBe(172);
  });

  it("always reveals the real height to the profile owner, even when hidden from others", async () => {
    const creator = await createApprovedCreator("Owner View", "owner-view", {
      heightCm: 190,
      showHeight: false,
    });

    const response = await request(testApp)
      .get(`/api/creators/by-handle/${creator.handle}`)
      .set("Authorization", authHeaderFor(creator.id));

    expect(response.status).toBe(200);
    expect(response.body.data.heightCm).toBe(190);
  });

  it("returns 404 for a handle that doesn't exist", async () => {
    const response = await request(testApp).get(
      `/api/creators/by-handle/no-such-handle-${randomUUID()}`,
    );

    expect(response.status).toBe(404);
  });

  it("serves a public profile for a member who isn't a muse, without the muse badge", async () => {
    const member = await createPlainUser("Not A Muse", "not-a-creator");

    const response = await request(testApp).get(`/api/creators/by-handle/${member.handle}`);

    expect(response.status).toBe(200);
    expect(response.body.data).toMatchObject({
      userId: member.id,
      isMuse: false,
      creatorStatus: CreatorStatus.NONE,
      taggedPiecesCount: 0,
    });
  });

  it("marks an approved muse's profile as a muse", async () => {
    const creator = await createApprovedCreator("Verified Muse", "verified-muse");

    const response = await request(testApp).get(`/api/creators/by-handle/${creator.handle}`);

    expect(response.body.data.isMuse).toBe(true);
  });

  it("returns 404 for a staff or brand account with a handle", async () => {
    const admin = await createUserWithRole("Staff Handle", "staff-handle", UserRole.ADMIN);
    const brandOwner = await createUserWithRole(
      "Brand Handle",
      "brand-handle",
      UserRole.BRAND_OWNER,
    );

    const adminResponse = await request(testApp).get(`/api/creators/by-handle/${admin.handle}`);
    const brandOwnerResponse = await request(testApp).get(
      `/api/creators/by-handle/${brandOwner.handle}`,
    );

    expect(adminResponse.status).toBe(404);
    expect(brandOwnerResponse.status).toBe(404);
  });

  it("returns 404 for a suspended member", async () => {
    const member = await createPlainUser("Suspended Member", "suspended-member");
    await prisma.user.update({
      where: { id: member.id },
      data: { accountStatus: AccountStatus.SUSPENDED },
    });

    const response = await request(testApp).get(`/api/creators/by-handle/${member.handle}`);

    expect(response.status).toBe(404);
  });

  it("keeps the equipped title badge out of the featured-badge list", async () => {
    const creator = await createApprovedCreator("Badge Wearer", "badge-wearer");
    const titleBadge = await prisma.badge.create({
      data: {
        name: `Title Badge ${randomUUID()}`,
        description: "A title-eligible badge for the dedup test.",
        category: "SPECIAL",
        rarity: "EXCLUSIVE",
        icon: "🎖️",
        designConfig: { shape: "hexagon", primaryColor: "#0ea5e9" },
        isTitleEligible: true,
        showProfileRing: true,
      },
    });
    const otherFeatured = await prisma.badge.create({
      data: {
        name: `Featured Badge ${randomUUID()}`,
        description: "A plain featured badge for the dedup test.",
        category: "CREATOR",
        rarity: "COMMON",
        icon: "⭐",
        designConfig: { shape: "circle", primaryColor: "#f97316" },
      },
    });
    await prisma.userBadge.create({
      data: { userId: creator.id, badgeId: titleBadge.id, isFeatured: true, isTitle: true },
    });
    await prisma.userBadge.create({
      data: { userId: creator.id, badgeId: otherFeatured.id, isFeatured: true },
    });

    const response = await request(testApp).get(`/api/creators/by-handle/${creator.handle}`);

    expect(response.status).toBe(200);
    expect(response.body.data.titleBadge).toMatchObject({
      id: titleBadge.id,
      showProfileRing: true,
    });
    const featuredIds = response.body.data.featuredBadges.map((badge: { id: string }) => badge.id);
    expect(featuredIds).toEqual([otherFeatured.id]);
  });
});

describe("GET /api/creators/by-handle/:handle/looks", () => {
  it("returns the muse's published looks", async () => {
    const creator = await createApprovedCreator("Look Poster", "look-poster");
    await prisma.creatorLook.create({
      data: {
        creatorId: creator.id,
        imageUrl: `https://cdn.outfiqe.test/${randomUUID()}.jpg`,
        caption: "A look",
      },
    });

    const response = await request(testApp).get(`/api/creators/by-handle/${creator.handle}/looks`);

    expect(response.status).toBe(200);
    expect(response.body.data.posts).toHaveLength(1);
  });

  it("returns a member's looks even while they are held from discovery", async () => {
    const member = await createPlainUser("Held Poster", "held-poster");
    await prisma.creatorLook.create({
      data: {
        creatorId: member.id,
        imageUrl: `https://cdn.outfiqe.test/${randomUUID()}.jpg`,
        caption: "A member look",
        discoveryStatus: LookDiscoveryStatus.HELD_NEW_ACCOUNT,
      },
    });

    const response = await request(testApp).get(`/api/creators/by-handle/${member.handle}/looks`);

    expect(response.status).toBe(200);
    expect(response.body.data.posts).toHaveLength(1);
  });

  it("returns 404 for a handle that doesn't exist", async () => {
    const response = await request(testApp).get(
      `/api/creators/by-handle/no-such-handle-${randomUUID()}/looks`,
    );

    expect(response.status).toBe(404);
  });
});

describe("POST /api/creators/apply", () => {
  it("moves a plain user into PENDING", async () => {
    const user = await createPlainUser("Applying User", "applying-user");

    const response = await request(testApp)
      .post("/api/creators/apply")
      .set("Authorization", authHeaderFor(user.id));

    expect(response.status).toBe(200);
    expect(response.body.data.creatorStatus).toBe(CreatorStatus.PENDING);

    const stored = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
    expect(stored.creatorStatus).toBe(CreatorStatus.PENDING);
  });

  it("rejects applying again once already PENDING", async () => {
    const user = await createPendingCreator("Already Pending", "already-pending");

    const response = await request(testApp)
      .post("/api/creators/apply")
      .set("Authorization", authHeaderFor(user.id));

    expect(response.status).toBe(409);
  });

  it("rejects applying again once already APPROVED", async () => {
    const creator = await createApprovedCreator("Already Approved", "already-approved");

    const response = await request(testApp)
      .post("/api/creators/apply")
      .set("Authorization", authHeaderFor(creator.id));

    expect(response.status).toBe(409);
  });

  it("requires authentication", async () => {
    const response = await request(testApp).post("/api/creators/apply");

    expect(response.status).toBe(401);
  });

  it("rejects a platform admin applying to become a muse", async () => {
    const admin = await createUserWithRole("Admin Applicant", "admin-applicant", UserRole.ADMIN);

    const response = await request(testApp)
      .post("/api/creators/apply")
      .set("Authorization", authHeaderFor(admin.id, UserRole.ADMIN));

    expect(response.status).toBe(403);
    expect(response.body.code).toBe("STAFF_CANNOT_APPLY");

    const stored = await prisma.user.findUniqueOrThrow({ where: { id: admin.id } });
    expect(stored.creatorStatus).toBe(CreatorStatus.NONE);
  });

  it("rejects a brand owner applying to become a muse", async () => {
    const brandOwner = await createUserWithRole(
      "Brand Owner Applicant",
      "brand-owner-applicant",
      UserRole.BRAND_OWNER,
    );

    const response = await request(testApp)
      .post("/api/creators/apply")
      .set("Authorization", authHeaderFor(brandOwner.id, UserRole.BRAND_OWNER));

    expect(response.status).toBe(403);
    expect(response.body.code).toBe("STAFF_CANNOT_APPLY");
  });
});

describe("GET /api/creators/me", () => {
  it("returns the caller's own profile", async () => {
    const creator = await createApprovedCreator("Self Viewer", "self-viewer");

    const response = await request(testApp)
      .get("/api/creators/me")
      .set("Authorization", authHeaderFor(creator.id));

    expect(response.status).toBe(200);
    expect(response.body.data).toMatchObject({ userId: creator.id, name: "Self Viewer" });
  });

  it("requires authentication", async () => {
    const response = await request(testApp).get("/api/creators/me");

    expect(response.status).toBe(401);
  });

  it("returns 404 when the token's user no longer exists", async () => {
    const response = await request(testApp)
      .get("/api/creators/me")
      .set("Authorization", authHeaderFor(randomUUID()));

    expect(response.status).toBe(404);
  });
});

describe("GET /api/creators/search", () => {
  it("returns matches with a total count", async () => {
    await createApprovedCreator("Search Target One", "search-target-one");

    const response = await request(testApp)
      .get("/api/creators/search")
      .query({ q: "Search Target One" });

    expect(response.status).toBe(200);
    expect(response.body.data.creators.length).toBeGreaterThan(0);
    expect(response.body.data).toHaveProperty("total");
    expect(response.body.data).toHaveProperty("nextCursor");
  });

  it("paginates using nextCursor", async () => {
    const tag = randomUUID().slice(0, 8);
    await createApprovedCreator(`Pager ${tag} A`, `pager-${tag}-a`);
    await createApprovedCreator(`Pager ${tag} B`, `pager-${tag}-b`);

    const first = await request(testApp)
      .get("/api/creators/search")
      .query({ q: `Pager ${tag}`, limit: 1 });

    expect(first.status).toBe(200);
    expect(first.body.data.creators).toHaveLength(1);
    expect(first.body.data.nextCursor).not.toBeNull();

    const second = await request(testApp)
      .get("/api/creators/search")
      .query({ q: `Pager ${tag}`, limit: 1, cursor: first.body.data.nextCursor });

    expect(second.status).toBe(200);
    expect(second.body.data.creators).toHaveLength(1);
    expect(second.body.data.creators[0].userId).not.toBe(first.body.data.creators[0].userId);
  });

  it("finds a verified shopper who is not a muse but not an unverified one", async () => {
    const tag = randomUUID().slice(0, 8);
    const verifiedMember = await createPlainUser(`Member ${tag} Verified`, `member-${tag}-v`);
    const unverifiedMember = await createPlainUser(`Member ${tag} Unverified`, `member-${tag}-u`);
    await prisma.user.update({ where: { id: verifiedMember.id }, data: { emailVerified: true } });

    const response = await request(testApp)
      .get("/api/creators/search")
      .query({ q: `Member ${tag}` });

    const foundIds = (response.body.data.creators as { userId: string }[]).map(
      ({ userId }) => userId,
    );
    expect(foundIds).toContain(verifiedMember.id);
    expect(foundIds).not.toContain(unverifiedMember.id);
  });

  it("returns an empty page for no match", async () => {
    const response = await request(testApp)
      .get("/api/creators/search")
      .query({ q: "zzznonexistentsearchzzz" });

    expect(response.status).toBe(200);
    expect(response.body.data.creators).toEqual([]);
    expect(response.body.data.nextCursor).toBeNull();
  });
});

describe("GET /api/creators (admin list)", () => {
  it("lists muses filtered by status for an admin", async () => {
    const admin = await createAdmin("List Admin", "list-admin");
    const pending = await createPendingCreator("Listed Pending", "listed-pending");

    const response = await request(testApp)
      .get("/api/creators")
      .query({ status: CreatorStatus.PENDING })
      .set("Authorization", adminAuthHeaderFor(admin.id));

    expect(response.status).toBe(200);
    expect(
      response.body.data.creators.some((entry: { userId: string }) => entry.userId === pending.id),
    ).toBe(true);
  });

  it("rejects a non-admin caller", async () => {
    const creator = await createApprovedCreator("Not Admin", "not-admin");

    const response = await request(testApp)
      .get("/api/creators")
      .set("Authorization", authHeaderFor(creator.id));

    expect(response.status).toBe(403);
  });

  it("requires authentication", async () => {
    const response = await request(testApp).get("/api/creators");

    expect(response.status).toBe(401);
  });
});

describe("POST /api/creators/:userId/approve", () => {
  it("approves a pending muse", async () => {
    const admin = await createAdmin("Approving Admin", "approving-admin");
    const pending = await createPendingCreator("To Be Approved", "to-be-approved");
    const publishSpy = vi.spyOn(eventBus, "publish");

    const response = await request(testApp)
      .post(`/api/creators/${pending.id}/approve`)
      .set("Authorization", adminAuthHeaderFor(admin.id));

    expect(response.status).toBe(200);

    const stored = await prisma.user.findUniqueOrThrow({ where: { id: pending.id } });
    expect(stored.creatorStatus).toBe(CreatorStatus.APPROVED);
    expect(stored.isCreator).toBe(true);
    expect(publishSpy).toHaveBeenCalledWith(DomainEvents.CREATOR_APPROVED, { userId: pending.id });
    publishSpy.mockRestore();
  });

  it("rejects approving a muse who isn't pending", async () => {
    const admin = await createAdmin("Approving Admin Two", "approving-admin-two");
    const creator = await createApprovedCreator("Already Done", "already-done");

    const response = await request(testApp)
      .post(`/api/creators/${creator.id}/approve`)
      .set("Authorization", adminAuthHeaderFor(admin.id));

    expect(response.status).toBe(409);
  });

  it("returns 404 for a user that doesn't exist", async () => {
    const admin = await createAdmin("Approving Admin Three", "approving-admin-three");

    const response = await request(testApp)
      .post(`/api/creators/${randomUUID()}/approve`)
      .set("Authorization", adminAuthHeaderFor(admin.id));

    expect(response.status).toBe(404);
  });

  it("rejects a non-admin caller", async () => {
    const pending = await createPendingCreator("Blocked Approval", "blocked-approval");

    const response = await request(testApp)
      .post(`/api/creators/${pending.id}/approve`)
      .set("Authorization", authHeaderFor(pending.id));

    expect(response.status).toBe(403);
  });

  it("rejects approving a target whose role isn't a customer, even if already pending", async () => {
    const admin = await createAdmin("Approving Admin Four", "approving-admin-four");
    const staffApplicant = await prisma.user.create({
      data: {
        email: `staff-pending-${randomUUID()}@outfiqe.test`,
        name: "Staff Pending Legacy",
        handle: `staff-pending-legacy-${randomUUID().slice(0, 6)}`,
        phone: uniquePhone(),
        passwordHash: "not-used-in-tests",
        role: UserRole.ADMIN,
        creatorStatus: CreatorStatus.PENDING,
      },
    });

    const response = await request(testApp)
      .post(`/api/creators/${staffApplicant.id}/approve`)
      .set("Authorization", adminAuthHeaderFor(admin.id));

    expect(response.status).toBe(403);
    expect(response.body.code).toBe("STAFF_CANNOT_APPLY");

    const stored = await prisma.user.findUniqueOrThrow({ where: { id: staffApplicant.id } });
    expect(stored.isCreator).toBe(false);
  });
});

describe("POST /api/creators/:userId/reject", () => {
  it("rejects a pending muse", async () => {
    const admin = await createAdmin("Rejecting Admin", "rejecting-admin");
    const pending = await createPendingCreator("To Be Rejected", "to-be-rejected");

    const response = await request(testApp)
      .post(`/api/creators/${pending.id}/reject`)
      .set("Authorization", adminAuthHeaderFor(admin.id));

    expect(response.status).toBe(200);

    const stored = await prisma.user.findUniqueOrThrow({ where: { id: pending.id } });
    expect(stored.creatorStatus).toBe(CreatorStatus.REJECTED);
    expect(stored.isCreator).toBe(false);
  });

  it("rejects rejecting a muse who isn't pending", async () => {
    const admin = await createAdmin("Rejecting Admin Two", "rejecting-admin-two");
    const creator = await createApprovedCreator("Not Pending", "not-pending-reject");

    const response = await request(testApp)
      .post(`/api/creators/${creator.id}/reject`)
      .set("Authorization", adminAuthHeaderFor(admin.id));

    expect(response.status).toBe(409);
  });

  it("rejects a non-admin caller", async () => {
    const pending = await createPendingCreator("Blocked Rejection", "blocked-rejection");

    const response = await request(testApp)
      .post(`/api/creators/${pending.id}/reject`)
      .set("Authorization", authHeaderFor(pending.id));

    expect(response.status).toBe(403);
  });
});

import { randomUUID } from "node:crypto";

import { addDays } from "date-fns/addDays";
import { subDays } from "date-fns/subDays";
import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";

import { prisma } from "#db/prisma.js";
import { AccountStatus, LookDiscoveryStatus, UserRole } from "#generated/prisma/enums.js";
import { PLATFORM_AUDIT_ACTION } from "#modules/platform-audit/platform-audit.constants.js";
import { platformSettingsService } from "#modules/platform-settings/platform-settings.service.js";
import { redis } from "#redis/redis.client.js";
import {
  authHeaderFor,
  createContentModerator,
  createCreator,
  createLook,
  createPlainUser,
  followCreator,
} from "#test/integration/creator-look-fixtures.js";
import { testApp } from "#test/integration/test-app.js";

import { NEW_ACCOUNT_AGE_DAYS } from "./creator-look.constants.js";
import { promoteHeldNewAccountLooks } from "./creator-look.discovery.js";
import { creatorLookService } from "./creator-look.service.js";

beforeEach(async () => {
  await redis.flushdb();
  platformSettingsService.invalidate();
});

const idsOf = (posts: { id: string }[]) => posts.map((post) => post.id);

const fetchFeedIds = async (tab: string, authHeader?: string) => {
  const feedRequest = request(testApp).get("/api/creator-looks/feed").query({ tab, limit: 30 });
  const response = authHeader
    ? await feedRequest.set("Authorization", authHeader)
    : await feedRequest;
  expect(response.status).toBe(200);
  return idsOf(response.body.data.posts);
};

const fetchProfileLooks = async (handle: string, authHeader?: string) => {
  const profileRequest = request(testApp).get(`/api/creators/by-handle/${handle}/looks`);
  const response = authHeader
    ? await profileRequest.set("Authorization", authHeader)
    : await profileRequest;
  expect(response.status).toBe(200);
  return response.body.data.posts as { id: string; discoveryStatus: string | null }[];
};

const setAccountAgeDays = (userId: string, ageDays: number) =>
  prisma.user.update({ where: { id: userId }, data: { createdAt: subDays(new Date(), ageDays) } });

describe("discovery surfaces gate on each look's discovery status", () => {
  it("shows an eligible member look in For You and trending without any muse status", async () => {
    const member = await createPlainUser("Eligible Member", "eligible-member");
    const look = await createLook(member.id, "Eligible member look");

    expect(await fetchFeedIds("for_you")).toContain(look.id);
    expect(await fetchFeedIds("trending")).toContain(look.id);
  });

  it("keeps held, review-held and suppressed looks out of For You, trending and hashtag tabs", async () => {
    const member = await createPlainUser("Held Member", "held-member");
    const tag = `gate${randomUUID().slice(0, 6)}`;
    const looks = await Promise.all([
      createLook(member.id, "Held new account", LookDiscoveryStatus.HELD_NEW_ACCOUNT),
      createLook(member.id, "Held review", LookDiscoveryStatus.HELD_REVIEW),
      createLook(member.id, "Suppressed", LookDiscoveryStatus.SUPPRESSED),
      createLook(member.id, "Eligible", LookDiscoveryStatus.ELIGIBLE),
    ]);
    await prisma.creatorLookHashtag.createMany({
      data: looks.map((look) => ({ creatorLookId: look.id, tag })),
    });
    const [heldNewAccount, heldReview, suppressed, eligible] = looks;

    for (const tab of ["for_you", "trending", tag]) {
      const ids = await fetchFeedIds(tab);
      expect(ids).toContain(eligible?.id);
      expect(ids).not.toContain(heldNewAccount?.id);
      expect(ids).not.toContain(heldReview?.id);
      expect(ids).not.toContain(suppressed?.id);
    }
  });

  it("drops a look from a warm trending snapshot once it is suppressed", async () => {
    const member = await createPlainUser("Snapshot Member", "snapshot-member");
    const look = await createLook(member.id, "Soon suppressed");
    const firstPage = await request(testApp)
      .get("/api/creator-looks/feed")
      .query({ tab: "trending", limit: 1 });
    expect(idsOf(firstPage.body.data.posts)).toContain(look.id);

    await prisma.creatorLook.update({
      where: { id: look.id },
      data: { discoveryStatus: LookDiscoveryStatus.SUPPRESSED },
    });

    expect(await fetchFeedIds("trending")).not.toContain(look.id);
  });

  it("shows a new-account-held look to followers in Following but not review-held or suppressed ones", async () => {
    const member = await createPlainUser("Followed Member", "followed-member");
    const viewer = await createPlainUser("Following Viewer", "following-viewer");
    await followCreator(viewer.id, member.id);
    const heldNewAccount = await createLook(
      member.id,
      "Held new account",
      LookDiscoveryStatus.HELD_NEW_ACCOUNT,
    );
    const heldReview = await createLook(member.id, "Held review", LookDiscoveryStatus.HELD_REVIEW);
    const suppressed = await createLook(member.id, "Suppressed", LookDiscoveryStatus.SUPPRESSED);

    const ids = await fetchFeedIds("following", authHeaderFor(viewer.id));

    expect(ids).toContain(heldNewAccount.id);
    expect(ids).not.toContain(heldReview.id);
    expect(ids).not.toContain(suppressed.id);
  });

  it("counts only eligible looks as new for discovery tabs and follower-visible looks for Following", async () => {
    const member = await createPlainUser("Counted Member", "counted-member");
    const viewer = await createPlainUser("Counting Viewer", "counting-viewer");
    await followCreator(viewer.id, member.id);
    await createLook(member.id, "Eligible", LookDiscoveryStatus.ELIGIBLE);
    await createLook(member.id, "Held new account", LookDiscoveryStatus.HELD_NEW_ACCOUNT);
    await createLook(member.id, "Suppressed", LookDiscoveryStatus.SUPPRESSED);
    const since = subDays(new Date(), 1);

    const discoveryCount = await creatorLookService.countNewSince(viewer.id, {
      tab: "trending",
      since,
    });
    const followingCount = await creatorLookService.countNewSince(viewer.id, {
      tab: "following",
      since,
    });

    expect(discoveryCount).toBe(1);
    expect(followingCount).toBe(2);
  });

  it("ranks only eligible looks in the trending hashtags", async () => {
    const member = await createPlainUser("Tagging Member", "tagging-member");
    const eligibleTag = `eligibletag${randomUUID().slice(0, 6)}`;
    const suppressedTag = `suppressedtag${randomUUID().slice(0, 6)}`;
    const eligible = await createLook(member.id, `#${eligibleTag}`);
    const suppressed = await createLook(
      member.id,
      `#${suppressedTag}`,
      LookDiscoveryStatus.SUPPRESSED,
    );
    await prisma.creatorLookHashtag.createMany({
      data: [
        { creatorLookId: eligible.id, tag: eligibleTag },
        { creatorLookId: suppressed.id, tag: suppressedTag },
      ],
    });

    const response = await request(testApp).get("/api/creator-looks/tags/trending");

    const tags = (response.body.data.tags as { tag: string }[]).map(({ tag }) => tag);
    expect(tags).toContain(eligibleTag);
    expect(tags).not.toContain(suppressedTag);
  });

  it("finds an eligible member look in search but not a suppressed one", async () => {
    const member = await createPlainUser("Searchable Member", "searchable-member");
    const marker = `findable${randomUUID().slice(0, 8)}`;
    const eligible = await createLook(member.id, `${marker} eligible`);
    const suppressed = await createLook(
      member.id,
      `${marker} suppressed`,
      LookDiscoveryStatus.SUPPRESSED,
    );

    const response = await request(testApp).get("/api/creator-looks/search").query({ q: marker });

    const ids = idsOf(response.body.data.posts);
    expect(ids).toContain(eligible.id);
    expect(ids).not.toContain(suppressed.id);
  });
});

describe("author profile list and public permalink", () => {
  it("shows follower-visible looks to others and everything to the author, exposing the status only to the author", async () => {
    const member = await createPlainUser("Profile Member", "profile-member");
    const stranger = await createPlainUser("Profile Stranger", "profile-stranger");
    const eligible = await createLook(member.id, "Eligible");
    const heldNewAccount = await createLook(
      member.id,
      "Held new account",
      LookDiscoveryStatus.HELD_NEW_ACCOUNT,
    );
    const heldReview = await createLook(member.id, "Held review", LookDiscoveryStatus.HELD_REVIEW);
    const suppressed = await createLook(member.id, "Suppressed", LookDiscoveryStatus.SUPPRESSED);

    const strangerView = await fetchProfileLooks(member.handle, authHeaderFor(stranger.id));
    const anonymousView = await fetchProfileLooks(member.handle);
    const authorView = await fetchProfileLooks(member.handle, authHeaderFor(member.id));

    expect(idsOf(strangerView).sort()).toEqual([eligible.id, heldNewAccount.id].sort());
    expect(idsOf(anonymousView).sort()).toEqual([eligible.id, heldNewAccount.id].sort());
    expect(strangerView.every((post) => post.discoveryStatus === null)).toBe(true);
    expect(idsOf(authorView).sort()).toEqual(
      [eligible.id, heldNewAccount.id, heldReview.id, suppressed.id].sort(),
    );
    expect(authorView.find((post) => post.id === suppressed.id)?.discoveryStatus).toBe(
      LookDiscoveryStatus.SUPPRESSED,
    );
  });

  it("returns 404 for a suppressed or review-held permalink to everyone but the author", async () => {
    const member = await createPlainUser("Permalink Member", "permalink-member");
    const stranger = await createPlainUser("Permalink Stranger", "permalink-stranger");
    const suppressed = await createLook(member.id, "Suppressed", LookDiscoveryStatus.SUPPRESSED);
    const heldReview = await createLook(member.id, "Held review", LookDiscoveryStatus.HELD_REVIEW);
    const heldNewAccount = await createLook(
      member.id,
      "Held new account",
      LookDiscoveryStatus.HELD_NEW_ACCOUNT,
    );

    for (const look of [suppressed, heldReview]) {
      const anonymous = await request(testApp).get(`/api/creator-looks/${look.id}/public`);
      const asStranger = await request(testApp)
        .get(`/api/creator-looks/${look.id}/public`)
        .set("Authorization", authHeaderFor(stranger.id));
      const asAuthor = await request(testApp)
        .get(`/api/creator-looks/${look.id}/public`)
        .set("Authorization", authHeaderFor(member.id));

      expect(anonymous.status).toBe(404);
      expect(asStranger.status).toBe(404);
      expect(asAuthor.status).toBe(200);
    }

    const heldPermalink = await request(testApp).get(
      `/api/creator-looks/${heldNewAccount.id}/public`,
    );
    expect(heldPermalink.status).toBe(200);
  });
});

describe("promoteHeldNewAccountLooks", () => {
  it("promotes held looks of accounts that have aged past the new-account window", async () => {
    const agedMember = await createPlainUser("Aged Member", "aged-member");
    await setAccountAgeDays(agedMember.id, NEW_ACCOUNT_AGE_DAYS + 1);
    const heldLook = await createLook(
      agedMember.id,
      "Held look",
      LookDiscoveryStatus.HELD_NEW_ACCOUNT,
    );
    await prisma.creatorLook.update({
      where: { id: heldLook.id },
      data: { discoveryHeldAt: new Date() },
    });

    const { promotedLooks } = await promoteHeldNewAccountLooks();

    const promoted = await prisma.creatorLook.findUniqueOrThrow({ where: { id: heldLook.id } });
    expect(promotedLooks).toBeGreaterThanOrEqual(1);
    expect(promoted.discoveryStatus).toBe(LookDiscoveryStatus.ELIGIBLE);
    expect(promoted.discoveryHeldAt).toBeNull();
  });

  it("leaves held looks of new, restricted, inactive or other-status authors and removed looks alone", async () => {
    const newMember = await createPlainUser("Still New Member", "still-new-member");
    const restrictedMember = await createPlainUser("Restricted Member", "restricted-member");
    const suspendedMember = await createPlainUser("Suspended Member", "suspended-member");
    const deletedLookMember = await createPlainUser("Deleted Look Member", "deleted-look-member");
    const reviewHeldMember = await createPlainUser("Review Held Member", "review-held-member");
    await Promise.all(
      [restrictedMember, suspendedMember, deletedLookMember, reviewHeldMember].map(({ id }) =>
        setAccountAgeDays(id, NEW_ACCOUNT_AGE_DAYS + 1),
      ),
    );
    await prisma.user.update({
      where: { id: restrictedMember.id },
      data: {
        postingRestrictedUntil: addDays(new Date(), 1),
      },
    });
    await prisma.user.update({
      where: { id: suspendedMember.id },
      data: { accountStatus: AccountStatus.SUSPENDED },
    });

    const stillNew = await createLook(
      newMember.id,
      "Still new",
      LookDiscoveryStatus.HELD_NEW_ACCOUNT,
    );
    const restricted = await createLook(
      restrictedMember.id,
      "Restricted",
      LookDiscoveryStatus.HELD_NEW_ACCOUNT,
    );
    const suspended = await createLook(
      suspendedMember.id,
      "Suspended author",
      LookDiscoveryStatus.HELD_NEW_ACCOUNT,
    );
    const removed = await createLook(
      deletedLookMember.id,
      "Removed",
      LookDiscoveryStatus.HELD_NEW_ACCOUNT,
    );
    await prisma.creatorLook.update({
      where: { id: removed.id },
      data: { deletedAt: new Date() },
    });
    const reviewHeld = await createLook(
      reviewHeldMember.id,
      "Review held",
      LookDiscoveryStatus.HELD_REVIEW,
    );

    await promoteHeldNewAccountLooks();

    const ids = [stillNew.id, restricted.id, suspended.id, removed.id, reviewHeld.id];
    const stored = await prisma.creatorLook.findMany({ where: { id: { in: ids } } });
    const statusById = new Map(stored.map((look) => [look.id, look.discoveryStatus]));
    expect(statusById.get(stillNew.id)).toBe(LookDiscoveryStatus.HELD_NEW_ACCOUNT);
    expect(statusById.get(restricted.id)).toBe(LookDiscoveryStatus.HELD_NEW_ACCOUNT);
    expect(statusById.get(suspended.id)).toBe(LookDiscoveryStatus.HELD_NEW_ACCOUNT);
    expect(statusById.get(removed.id)).toBe(LookDiscoveryStatus.HELD_NEW_ACCOUNT);
    expect(statusById.get(reviewHeld.id)).toBe(LookDiscoveryStatus.HELD_REVIEW);
  });

  it("is idempotent when run twice", async () => {
    const agedMember = await createPlainUser("Twice Member", "twice-member");
    await setAccountAgeDays(agedMember.id, NEW_ACCOUNT_AGE_DAYS + 1);
    await createLook(agedMember.id, "Held", LookDiscoveryStatus.HELD_NEW_ACCOUNT);

    await promoteHeldNewAccountLooks();
    const secondRun = await promoteHeldNewAccountLooks();

    expect(secondRun.promotedLooks).toBe(0);
  });
});

describe("PATCH /api/creator-looks/:lookId/discovery", () => {
  it("requires authentication", async () => {
    const response = await request(testApp)
      .patch(`/api/creator-looks/${randomUUID()}/discovery`)
      .send({ discoveryStatus: LookDiscoveryStatus.SUPPRESSED });

    expect(response.status).toBe(401);
  });

  it("forbids a signed-in shopper", async () => {
    const member = await createPlainUser("Not Staff", "not-staff");
    const look = await createLook(member.id, "Own look");

    const response = await request(testApp)
      .patch(`/api/creator-looks/${look.id}/discovery`)
      .set("Authorization", authHeaderFor(member.id))
      .send({ discoveryStatus: LookDiscoveryStatus.SUPPRESSED });

    expect(response.status).toBe(403);
  });

  it("lets a moderator suppress and restore a look, recording each change", async () => {
    const owner = await createCreator("Moderated Muse", "moderated-muse");
    const moderator = await createContentModerator("Discovery Moderator", "discovery-moderator");
    const look = await createLook(owner.id, "Moderated look");
    const moderatorHeader = authHeaderFor(moderator.id, UserRole.ADMIN);

    const suppress = await request(testApp)
      .patch(`/api/creator-looks/${look.id}/discovery`)
      .set("Authorization", moderatorHeader)
      .send({ discoveryStatus: LookDiscoveryStatus.SUPPRESSED });
    const suppressed = await prisma.creatorLook.findUniqueOrThrow({ where: { id: look.id } });

    expect(suppress.status).toBe(200);
    expect(suppressed.discoveryStatus).toBe(LookDiscoveryStatus.SUPPRESSED);
    expect(suppressed.discoveryHeldAt).not.toBeNull();
    expect(await fetchFeedIds("for_you")).not.toContain(look.id);

    const restore = await request(testApp)
      .patch(`/api/creator-looks/${look.id}/discovery`)
      .set("Authorization", moderatorHeader)
      .send({ discoveryStatus: LookDiscoveryStatus.ELIGIBLE });
    const restored = await prisma.creatorLook.findUniqueOrThrow({ where: { id: look.id } });

    expect(restore.status).toBe(200);
    expect(restored.discoveryStatus).toBe(LookDiscoveryStatus.ELIGIBLE);
    expect(restored.discoveryHeldAt).toBeNull();

    const auditEntries = await prisma.platformAuditLog.findMany({
      where: { targetType: "CreatorLook", targetId: look.id },
    });
    expect(auditEntries).toHaveLength(2);
    expect(auditEntries[0]).toMatchObject({
      actorUserId: moderator.id,
      onBehalfOfUserId: owner.id,
      action: PLATFORM_AUDIT_ACTION.CREATOR_LOOK_DISCOVERY_SET_BY_ADMIN,
    });
  });

  it("rejects statuses staff cannot set and unknown looks", async () => {
    const owner = await createCreator("Rejected Muse", "rejected-muse");
    const moderator = await createContentModerator("Rejecting Moderator", "rejecting-moderator");
    const look = await createLook(owner.id, "Look");
    const moderatorHeader = authHeaderFor(moderator.id, UserRole.ADMIN);

    const heldStatus = await request(testApp)
      .patch(`/api/creator-looks/${look.id}/discovery`)
      .set("Authorization", moderatorHeader)
      .send({ discoveryStatus: LookDiscoveryStatus.HELD_REVIEW });
    const unknownLook = await request(testApp)
      .patch(`/api/creator-looks/${randomUUID()}/discovery`)
      .set("Authorization", moderatorHeader)
      .send({ discoveryStatus: LookDiscoveryStatus.SUPPRESSED });

    expect(heldStatus.status).toBe(422);
    expect(unknownLook.status).toBe(404);
  });
});

describe("GET /api/creator-looks/admin discovery fields", () => {
  it("returns category and discovery status and filters by discovery status", async () => {
    const owner = await createPlainUser("Admin Listed Member", "admin-listed-member");
    const moderator = await createContentModerator("Listing Moderator", "listing-moderator");
    const suppressed = await createLook(owner.id, "Suppressed", LookDiscoveryStatus.SUPPRESSED);
    await createLook(owner.id, "Eligible");

    const response = await request(testApp)
      .get("/api/creator-looks/admin")
      .query({ discoveryStatus: LookDiscoveryStatus.SUPPRESSED })
      .set("Authorization", authHeaderFor(moderator.id, UserRole.ADMIN));

    expect(response.status).toBe(200);
    const items = response.body.data.items as { id: string; discoveryStatus: string }[];
    expect(items.map(({ id }) => id)).toEqual([suppressed.id]);
    expect(response.body.data.items[0]).toMatchObject({
      discoveryStatus: LookDiscoveryStatus.SUPPRESSED,
      category: "OUTFIT",
    });
  });
});

import { randomUUID } from "node:crypto";

import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { HTTP_STATUS } from "#constants/http.constants.js";
import { prisma } from "#db/prisma.js";
import {
  CreatorStatus,
  FeatureFlagRollout,
  NotificationType,
  OutfitMemberRole,
  OutfitPhotoKind,
} from "#generated/prisma/enums.js";
import { hashPassword } from "#lib/password.utils.js";
import { platformSettingsService } from "#modules/platform-settings/platform-settings.service.js";
import { redis } from "#redis/redis.client.js";
import { DEFAULT_TEST_PASSWORD } from "#test/integration/auth-fixtures.js";
import { seedClosureCode, TEST_CLOSURE_CODE } from "#test/integration/closure-code-fixtures.js";
import {
  createApprovedProduct,
  createImageAsset,
  createLook,
  tagProduct,
} from "#test/integration/creator-look-fixtures.js";
import {
  createDirectConversation,
  createOutfitProduct,
  createOutfitUser,
  currentBuildVersion,
  type OutfitTestUser,
  seedOutfitSlotTypes,
  setFeatureFlagRollout,
  startBuildOrFail,
  turnOutfitBuilderOn,
  writeToBuild,
} from "#test/integration/outfit-fixtures.js";
import { createSignedInUser } from "#test/integration/policy-fixtures.js";
import { testApp } from "#test/integration/test-app.js";

const { sendEmailMock } = vi.hoisted(() => ({ sendEmailMock: vi.fn() }));

vi.mock("#lib/email.utils.js", () => ({ sendEmail: sendEmailMock }));

const IDENTIFYING_WORD = "zanzibar";
const REOPEN_TOKEN_PATTERN = /reopen-account\?token=([\w.-]+)/;
const GROUPED_ACTOR_COUNT = 2;
const REVIEW_RATING = 5;

beforeEach(async () => {
  sendEmailMock.mockReset();
  sendEmailMock.mockResolvedValue(true);
  await redis.flushdb();
  platformSettingsService.invalidate();
  await turnOutfitBuilderOn();
  await setFeatureFlagRollout("outfit_public_feed", FeatureFlagRollout.EVERYONE);
  await setFeatureFlagRollout("outfit_photos", FeatureFlagRollout.EVERYONE);
  await seedOutfitSlotTypes();
});

const identifyingUrl = (label: string) =>
  `https://cdn.outfiqe.test/${IDENTIFYING_WORD}-${label}-${randomUUID()}.jpg`;

const createSubject = async () => {
  const account = await createOutfitUser("Zanzibar Quill");
  const handle = `${IDENTIFYING_WORD}-${randomUUID().slice(0, 6)}`;
  await prisma.user.update({
    where: { id: account.id },
    data: {
      handle,
      avatarUrl: identifyingUrl("avatar"),
      passwordHash: await hashPassword(DEFAULT_TEST_PASSWORD),
      isCreator: true,
      creatorStatus: CreatorStatus.APPROVED,
    },
  });
  return { ...account, handle };
};

const createMaker = async () => {
  const maker = await createOutfitUser("Other Maker");
  await prisma.user.update({
    where: { id: maker.id },
    data: { isCreator: true, creatorStatus: CreatorStatus.APPROVED },
  });
  return maker;
};

const writeAtCurrentVersion = async (
  caller: OutfitTestUser,
  method: "put" | "post" | "patch",
  outfitId: string,
  path: string,
  body?: Record<string, unknown>,
) => {
  const response = await writeToBuild(
    caller,
    method,
    `/${outfitId}${path}`,
    await currentBuildVersion(outfitId),
    body,
  );
  expect(response.status).toBeLessThan(HTTP_STATUS.BAD_REQUEST);
};

const createPublicBuild = async (owner: OutfitTestUser, title: string): Promise<string> => {
  const outfitId = await startBuildOrFail(owner);
  const shirt = await createOutfitProduct("tops");
  const trousers = await createOutfitProduct("bottoms");
  await writeAtCurrentVersion(owner, "patch", outfitId, "/settings", { title });
  await writeAtCurrentVersion(owner, "put", outfitId, "/slots/top/positions/0", {
    productId: shirt.id,
  });
  await writeAtCurrentVersion(owner, "put", outfitId, "/slots/bottom/positions/0", {
    productId: trousers.id,
  });
  await writeAtCurrentVersion(owner, "put", outfitId, "/happy", { isHappy: true });
  await writeAtCurrentVersion(owner, "post", outfitId, "/lock");
  await writeAtCurrentVersion(owner, "put", outfitId, "/visibility", { visibility: "PUBLIC" });
  return outfitId;
};

const createEveryKindOfContent = async () => {
  const subject = await createSubject();
  const maker = await createMaker();
  const viewer = await createSignedInUser();

  const look = await createLook(subject.id, "Zanzibar caption");
  await prisma.creatorLook.update({
    where: { id: look.id },
    data: { imageUrl: identifyingUrl("look") },
  });
  const product = await createApprovedProduct("Linen Shirt");
  await tagProduct(look.id, product.id);

  const makerLook = await createLook(maker.id, "Evening layers");
  const answeredChime = await prisma.creatorLookComment.create({
    data: { creatorLookId: makerLook.id, userId: subject.id, body: "Zanzibar chime" },
  });
  await prisma.creatorLookComment.create({
    data: {
      creatorLookId: makerLook.id,
      userId: viewer.userId,
      parentCommentId: answeredChime.id,
      body: "Agreed",
    },
  });
  await prisma.creatorLookComment.create({
    data: { creatorLookId: makerLook.id, userId: subject.id, body: "Second zanzibar chime" },
  });

  await prisma.follow.createMany({
    data: [
      { followerId: subject.id, followingType: "USER", followingId: maker.id },
      { followerId: viewer.userId, followingType: "USER", followingId: subject.id },
    ],
  });

  await prisma.productReview.create({
    data: {
      productId: product.id,
      userId: subject.id,
      rating: REVIEW_RATING,
      body: "Fits well",
      images: { create: { url: identifyingUrl("review") } },
    },
  });

  const subjectBuildId = await createPublicBuild(subject, "Zanzibar build");
  const makerBuildId = await createPublicBuild(maker, "Festival layers");
  await prisma.outfitMember.create({
    data: { outfitId: makerBuildId, userId: subject.id, role: OutfitMemberRole.EDITOR },
  });
  const { id: imageAssetId } = await createImageAsset(subject.id);
  await prisma.outfitPhoto.create({
    data: {
      outfitId: makerBuildId,
      uploaderId: subject.id,
      kind: OutfitPhotoKind.TRY_ON,
      imageAssetId,
      imageUrl: identifyingUrl("build-photo"),
    },
  });
  await prisma.outfitComment.create({
    data: { outfitId: makerBuildId, userId: subject.id, body: "Zanzibar build chime" },
  });

  const conversation = await createDirectConversation(maker, subject);
  await prisma.message.create({
    data: { conversationId: conversation.id, senderId: subject.id, body: "See you soon" },
  });
  await prisma.conversation.update({
    where: { id: conversation.id },
    data: { lastMessageAt: new Date(), lastMessagePreview: "See you soon" },
  });

  const subjectSnapshot = {
    id: subject.id,
    name: subject.name,
    handle: subject.handle,
    avatarUrl: identifyingUrl("avatar"),
    isCreator: true,
  };
  await prisma.notification.createMany({
    data: [
      {
        recipientId: maker.id,
        actorId: subject.id,
        type: NotificationType.NEW_FOLLOWER,
        targetPath: `/creator/${subject.handle}`,
        metadata: { recentActors: [subjectSnapshot] },
      },
      {
        recipientId: maker.id,
        actorId: subject.id,
        actorCount: GROUPED_ACTOR_COUNT,
        type: NotificationType.LOOK_LIKED,
        metadata: { recentActors: [subjectSnapshot] },
      },
    ],
  });

  const asViewer = viewer.authHeader;
  const surfaces: Record<string, { path: string; auth?: string }> = {
    profile: { path: `/api/creators/by-handle/${subject.handle}` },
    profileLooks: { path: `/api/creators/by-handle/${subject.handle}/looks` },
    creatorSearch: { path: `/api/creators/search?q=${IDENTIFYING_WORD}` },
    creatorAutocomplete: { path: `/api/creators/autocomplete?q=${IDENTIFYING_WORD}` },
    feed: { path: "/api/creator-looks/feed" },
    featuredLooks: { path: "/api/creator-looks" },
    lookSearch: { path: `/api/creator-looks/search?q=${IDENTIFYING_WORD}` },
    lookAutocomplete: { path: `/api/creator-looks/autocomplete?q=${IDENTIFYING_WORD}` },
    lookPage: { path: `/api/creator-looks/${look.id}/public` },
    lookDetail: { path: `/api/creator-looks/${look.id}`, auth: asViewer },
    lookComments: { path: `/api/creator-looks/${makerLook.id}/comments`, auth: asViewer },
    commentReplies: {
      path: `/api/creator-looks/${makerLook.id}/comments/${answeredChime.id}/replies`,
      auth: asViewer,
    },
    followers: { path: `/api/follows/user/${maker.id}/followers` },
    following: { path: `/api/follows/user/${viewer.userId}/following`, auth: asViewer },
    leaderboard: { path: "/api/creator-leaderboard?category=TOP_CREATOR" },
    product: { path: `/api/products/${product.id}` },
    reviews: { path: `/api/products/${product.id}/reviews` },
    publicBuilds: { path: "/api/outfits/public" },
    publicBuild: { path: `/api/outfits/${subjectBuildId}/public` },
    sharedBuild: { path: `/api/outfits/${makerBuildId}`, auth: maker.auth },
    sharedBuildPage: { path: `/api/outfits/${makerBuildId}/public`, auth: maker.auth },
    buildComments: { path: `/api/outfits/${makerBuildId}/comments`, auth: asViewer },
    conversations: { path: "/api/conversations", auth: maker.auth },
    messages: { path: `/api/conversations/${conversation.id}/messages`, auth: maker.auth },
    notifications: { path: "/api/notifications", auth: maker.auth },
  };

  return { subject, surfaces };
};

const findSurfacesNamingTheSubject = async (
  surfaces: Record<string, { path: string; auth?: string }>,
): Promise<string[]> => {
  const namingSurfaces: string[] = [];
  for (const [surfaceName, { path, auth }] of Object.entries(surfaces)) {
    const pending = request(testApp).get(path);
    const response = await (auth ? pending.set("Authorization", auth) : pending);
    expect(response.status, surfaceName).toBeLessThan(HTTP_STATUS.INTERNAL_SERVER_ERROR);

    const isRefused = response.status >= HTTP_STATUS.BAD_REQUEST;
    const answer = JSON.stringify(response.body.data ?? null).toLowerCase();
    if (!isRefused && answer.includes(IDENTIFYING_WORD)) {
      namingSurfaces.push(surfaceName);
    }
  }
  return namingSurfaces;
};

describe("content of an account that asked to close", () => {
  it("names nobody on public or other-person reads, and returns in full on reopening", async () => {
    const { subject, surfaces } = await createEveryKindOfContent();
    const namingWhileActive = await findSurfacesNamingTheSubject(surfaces);

    expect(namingWhileActive).toEqual(
      expect.arrayContaining([
        "profile",
        "profileLooks",
        "lookPage",
        "lookComments",
        "followers",
        "following",
        "reviews",
        "publicBuild",
        "sharedBuild",
        "buildComments",
        "conversations",
        "messages",
        "notifications",
      ]),
    );

    await seedClosureCode(subject.id);
    const closed = await request(testApp)
      .post("/api/account/closure-request")
      .set("Authorization", subject.auth)
      .send({ reason: "No longer needed", code: TEST_CLOSURE_CODE });
    expect(closed.status).toBe(HTTP_STATUS.CREATED);

    expect(await findSurfacesNamingTheSubject(surfaces)).toEqual([]);

    const sentBody: string = sendEmailMock.mock.lastCall?.[0].body ?? "";
    const reopened = await request(testApp)
      .post("/api/account/reopen")
      .send({ token: REOPEN_TOKEN_PATTERN.exec(sentBody)?.[1] });
    expect(reopened.status).toBe(HTTP_STATUS.OK);

    expect(await findSurfacesNamingTheSubject(surfaces)).toEqual(namingWhileActive);
  });
});

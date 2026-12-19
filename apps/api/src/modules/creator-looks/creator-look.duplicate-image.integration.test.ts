import { subDays } from "date-fns/subDays";
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { prisma } from "#db/prisma.js";
import {
  ContentReportReason,
  ContentReportSource,
  ContentReportTarget,
  LookCategory,
  LookDiscoveryStatus,
} from "#generated/prisma/enums.js";
import { redis } from "#redis/redis.client.js";
import {
  authHeaderFor,
  buildUploadedPhotoFields,
  createPlainUser,
} from "#test/integration/creator-look-fixtures.js";
import { testApp } from "#test/integration/test-app.js";

import {
  DUPLICATE_IMAGE_LOOKBACK_DAYS,
  DUPLICATE_IMAGE_MAX_HAMMING_DISTANCE,
  NEW_ACCOUNT_AGE_DAYS,
} from "./creator-look.constants.js";
import { creatorLookRepository } from "./creator-look.repository.js";

const ESTABLISHED_ACCOUNT_AGE_DAYS = NEW_ACCOUNT_AGE_DAYS + 1;
const ORIGINAL_HASH = 0x0f0f_0f0f_0f0f_0f0fn;

const flipLowBits = (hash: bigint, bitCount: number): bigint =>
  hash ^ ((1n << BigInt(bitCount)) - 1n);

const createEstablishedMember = async (name: string, handle: string) => {
  const member = await createPlainUser(name, handle);
  await prisma.user.update({
    where: { id: member.id },
    data: { createdAt: subDays(new Date(), ESTABLISHED_ACCOUNT_AGE_DAYS) },
  });
  return member;
};

const postLookWithHash = async (userId: string, perceptualHash: bigint | null) => {
  const photos = await buildUploadedPhotoFields(userId);
  await prisma.imageProcessingAsset.updateMany({
    where: { id: { in: photos.imageAssetIds } },
    data: { perceptualHash },
  });
  const response = await request(testApp)
    .post("/api/creator-looks")
    .set("Authorization", authHeaderFor(userId))
    .send({ category: LookCategory.OUTFIT, ...photos, taggedProducts: [] });
  expect(response.status).toBe(201);
  return response.body.data.id as string;
};

const findLookStatus = async (lookId: string) =>
  (await prisma.creatorLook.findUniqueOrThrow({ where: { id: lookId } })).discoveryStatus;

beforeEach(async () => {
  await redis.flushdb();
});

describe("duplicate image check on look create", () => {
  it("holds a look for review and opens a system report when another account already posted a near-identical image", async () => {
    const originalPoster = await createEstablishedMember("Original Poster", "original-poster");
    const copier = await createEstablishedMember("Copier", "copier");
    const originalLookId = await postLookWithHash(originalPoster.id, ORIGINAL_HASH);

    const copyLookId = await postLookWithHash(
      copier.id,
      flipLowBits(ORIGINAL_HASH, DUPLICATE_IMAGE_MAX_HAMMING_DISTANCE),
    );

    expect(await findLookStatus(copyLookId)).toBe(LookDiscoveryStatus.HELD_REVIEW);
    const heldLook = await prisma.creatorLook.findUniqueOrThrow({ where: { id: copyLookId } });
    expect(heldLook.discoveryHeldAt).not.toBeNull();
    const systemReport = await prisma.contentReport.findFirstOrThrow({
      where: { targetId: copyLookId },
    });
    expect(systemReport).toMatchObject({
      targetType: ContentReportTarget.CREATOR_LOOK,
      reason: ContentReportReason.INTELLECTUAL_PROPERTY,
      source: ContentReportSource.SYSTEM_DUPLICATE_IMAGE,
      reportedById: null,
      status: "OPEN",
    });
    expect(systemReport.note).toContain(originalLookId);
  });

  it("does not hold a look whose image is further than the allowed distance", async () => {
    const originalPoster = await createEstablishedMember("Far Original", "far-original");
    const otherMember = await createEstablishedMember("Far Other", "far-other");
    await postLookWithHash(originalPoster.id, ORIGINAL_HASH);

    const otherLookId = await postLookWithHash(
      otherMember.id,
      flipLowBits(ORIGINAL_HASH, DUPLICATE_IMAGE_MAX_HAMMING_DISTANCE + 1),
    );

    expect(await findLookStatus(otherLookId)).toBe(LookDiscoveryStatus.ELIGIBLE);
    expect(await prisma.contentReport.count({ where: { targetId: otherLookId } })).toBe(0);
  });

  it("lets the same account reuse its own image", async () => {
    const member = await createEstablishedMember("Self Reuser", "self-reuser");
    await postLookWithHash(member.id, ORIGINAL_HASH);

    const secondLookId = await postLookWithHash(member.id, ORIGINAL_HASH);

    expect(await findLookStatus(secondLookId)).toBe(LookDiscoveryStatus.ELIGIBLE);
    expect(await prisma.contentReport.count({ where: { targetId: secondLookId } })).toBe(0);
  });

  it("ignores matches on looks that were removed or are older than the lookback window", async () => {
    const originalPoster = await createEstablishedMember("Stale Original", "stale-original");
    const newcomer = await createEstablishedMember("Stale Newcomer", "stale-newcomer");
    const removedLookId = await postLookWithHash(originalPoster.id, ORIGINAL_HASH);
    await prisma.creatorLook.update({
      where: { id: removedLookId },
      data: { deletedAt: new Date() },
    });
    const staleLookId = await postLookWithHash(originalPoster.id, flipLowBits(ORIGINAL_HASH, 1));
    await prisma.creatorLook.update({
      where: { id: staleLookId },
      data: { createdAt: subDays(new Date(), DUPLICATE_IMAGE_LOOKBACK_DAYS + 1) },
    });

    const newcomerLookId = await postLookWithHash(newcomer.id, ORIGINAL_HASH);

    expect(await findLookStatus(newcomerLookId)).toBe(LookDiscoveryStatus.ELIGIBLE);
  });

  it("does not match images without a stored hash", async () => {
    const originalPoster = await createEstablishedMember("Unhashed Original", "unhashed-original");
    const newcomer = await createEstablishedMember("Unhashed Newcomer", "unhashed-newcomer");
    await postLookWithHash(originalPoster.id, null);

    const newcomerLookId = await postLookWithHash(newcomer.id, null);

    expect(await findLookStatus(newcomerLookId)).toBe(LookDiscoveryStatus.ELIGIBLE);
  });

  it("still publishes with the normal status when the duplicate check fails", async () => {
    const member = await createEstablishedMember("Fail Open", "fail-open");
    vi.spyOn(creatorLookRepository, "findLookWithDuplicateImage").mockRejectedValueOnce(
      new Error("query failed"),
    );

    const lookId = await postLookWithHash(member.id, ORIGINAL_HASH);

    expect(await findLookStatus(lookId)).toBe(LookDiscoveryStatus.ELIGIBLE);
  });
});

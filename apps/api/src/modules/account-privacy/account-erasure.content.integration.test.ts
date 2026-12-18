import { randomUUID } from "node:crypto";

import { beforeEach, describe, expect, it, type MockInstance, vi } from "vitest";

import { prisma } from "#db/prisma.js";
import {
  AccountErasureStatus,
  AccountStatus,
  ContentReportReason,
  ContentReportStatus,
  ContentReportTarget,
  OutfitMemberRole,
  OutfitPhotoKind,
  OutfitPhotoStatus,
} from "#generated/prisma/enums.js";
import { storage } from "#storage/storage.js";
import {
  createApprovedProduct,
  createImageAsset,
  createLook,
  createPlainUser,
  tagProduct,
} from "#test/integration/creator-look-fixtures.js";
import { createClosedAccountPastReopenWindow } from "#test/integration/erasure-fixtures.js";

import { accountErasureRepository } from "./account-erasure.repository.js";
import { accountErasureWorker } from "./account-erasure.worker.js";
import { ERASED_COMMENT_PLACEHOLDER } from "./account-privacy.constants.js";

vi.mock("#lib/email.utils.js", () => ({ sendEmail: vi.fn().mockResolvedValue(true) }));

const ORIGINAL_KEY = "originals/post-photo.jpg";
const VARIANT_KEY = "variants/post-photo-640.webp";
const THUMBNAIL_KEY = "thumbs/post-photo.jpg";
const REVIEW_RATING = 4;

let deleteSpy: MockInstance<typeof storage.delete>;

beforeEach(() => {
  vi.restoreAllMocks();
  deleteSpy = vi.spyOn(storage, "delete").mockResolvedValue(undefined);
});

const createPhotoAsset = async (ownerId: string) => {
  const asset = await createImageAsset(ownerId);
  return prisma.imageProcessingAsset.update({
    where: { id: asset.id },
    data: {
      originalStorageKey: ORIGINAL_KEY,
      thumbnailStorageKey: THUMBNAIL_KEY,
      encodedVariants: [{ width: 640, format: "webp", storageKey: VARIANT_KEY, bytes: 1000 }],
    },
  });
};

const createLookWithPhoto = async (creatorId: string, caption: string) => {
  const look = await createLook(creatorId, caption);
  const asset = await createPhotoAsset(creatorId);
  await prisma.creatorLookImage.create({
    data: {
      creatorLookId: look.id,
      url: `https://cdn.outfiqe.test/${randomUUID()}.jpg`,
      imageAssetId: asset.id,
    },
  });
  return { look, asset };
};

describe("erasing a closed account's posts", () => {
  it("removes the pictures and keeps the tombstone, its product tags and other people's activity", async () => {
    const closed = await createClosedAccountPastReopenWindow();
    const fan = await createPlainUser("Fan", `fan-${randomUUID().slice(0, 8)}`);
    const { look, asset } = await createLookWithPhoto(closed.userId, "My summer look");
    const product = await createApprovedProduct("Linen shirt");
    await tagProduct(look.id, product.id);
    await prisma.creatorLookLike.create({ data: { creatorLookId: look.id, userId: fan.id } });
    await prisma.creatorLookSave.create({ data: { creatorLookId: look.id, userId: fan.id } });
    await prisma.creatorLookComment.create({
      data: { creatorLookId: look.id, userId: fan.id, body: "Love it" },
    });
    await prisma.creatorLookView.create({
      data: { creatorLookId: look.id, viewerId: fan.id, sessionId: randomUUID() },
    });
    await prisma.creatorLook.update({
      where: { id: look.id },
      data: { likeCount: 1, saveCount: 1, commentCount: 1, viewCount: 1 },
    });

    await accountErasureWorker.runSweep();

    const tombstone = await prisma.creatorLook.findUniqueOrThrow({ where: { id: look.id } });
    expect(tombstone.caption).toBeNull();
    expect(tombstone.imageUrl).toBe("");
    expect(tombstone.deletedAt).not.toBeNull();
    expect(tombstone.erasedAt).not.toBeNull();
    expect(tombstone.creatorId).toBe(closed.userId);
    expect(await prisma.creatorLookImage.count({ where: { creatorLookId: look.id } })).toBe(0);
    expect(await prisma.creatorLookLike.count({ where: { creatorLookId: look.id } })).toBe(1);
    expect(await prisma.creatorLookSave.count({ where: { creatorLookId: look.id } })).toBe(1);
    expect(await prisma.creatorLookComment.count({ where: { creatorLookId: look.id } })).toBe(1);
    expect(await prisma.creatorLookView.count({ where: { creatorLookId: look.id } })).toBe(1);
    expect(tombstone).toMatchObject({ likeCount: 1, saveCount: 1, commentCount: 1, viewCount: 1 });
    expect(await prisma.creatorLookProduct.count({ where: { creatorLookId: look.id } })).toBe(1);
    expect(await prisma.imageProcessingAsset.findUnique({ where: { id: asset.id } })).toBeNull();
    const deletedKeys = deleteSpy.mock.calls.map(([storageKey]) => storageKey);
    expect(deletedKeys).toEqual(
      expect.arrayContaining([ORIGINAL_KEY, VARIANT_KEY, THUMBNAIL_KEY, asset.tempStorageKey]),
    );
  });

  it("keeps a picture that something else still uses", async () => {
    const closed = await createClosedAccountPastReopenWindow();
    const { asset } = await createLookWithPhoto(closed.userId, "Shared picture");
    const otherUser = await createPlainUser("Other", `ot-${randomUUID().slice(0, 8)}`);
    await prisma.user.update({
      where: { id: otherUser.id },
      data: { avatarImageAssetId: asset.id },
    });

    await accountErasureWorker.runSweep();

    expect(
      await prisma.imageProcessingAsset.findUnique({ where: { id: asset.id } }),
    ).not.toBeNull();
    expect(deleteSpy).not.toHaveBeenCalledWith(ORIGINAL_KEY);
  });

  it("does not touch another person's posts", async () => {
    await createClosedAccountPastReopenWindow();
    const bystander = await createPlainUser("Bystander", `by-${randomUUID().slice(0, 8)}`);
    const { look } = await createLookWithPhoto(bystander.id, "Not mine to erase");

    await accountErasureWorker.runSweep();

    const untouched = await prisma.creatorLook.findUniqueOrThrow({ where: { id: look.id } });
    expect(untouched.caption).toBe("Not mine to erase");
    expect(untouched.erasedAt).toBeNull();
  });
});

describe("erasing a closed account's comments and reviews", () => {
  it("replaces comments on other people's posts and keeps everyone else's", async () => {
    const closed = await createClosedAccountPastReopenWindow();
    const author = await createPlainUser("Author", `au-${randomUUID().slice(0, 8)}`);
    const look = await createLook(author.id, "Someone else's post");
    const mine = await prisma.creatorLookComment.create({
      data: { creatorLookId: look.id, userId: closed.userId, body: "Nice colours" },
    });
    const theirs = await prisma.creatorLookComment.create({
      data: { creatorLookId: look.id, userId: author.id, body: "Thanks!" },
    });

    await accountErasureWorker.runSweep();

    const replaced = await prisma.creatorLookComment.findUniqueOrThrow({ where: { id: mine.id } });
    expect(replaced.body).toBe(ERASED_COMMENT_PLACEHOLDER);
    expect(replaced.erasedAt).not.toBeNull();
    expect(replaced.deletedAt).toBeNull();
    const kept = await prisma.creatorLookComment.findUniqueOrThrow({ where: { id: theirs.id } });
    expect(kept.body).toBe("Thanks!");
  });

  it("removes review pictures and keeps the written review and rating", async () => {
    const closed = await createClosedAccountPastReopenWindow();
    const product = await createApprovedProduct("Denim jacket");
    const review = await prisma.productReview.create({
      data: {
        productId: product.id,
        userId: closed.userId,
        rating: REVIEW_RATING,
        body: "Fits well",
      },
    });
    const asset = await createPhotoAsset(closed.userId);
    await prisma.productReviewImage.create({
      data: {
        reviewId: review.id,
        url: "https://cdn.outfiqe.test/review.jpg",
        imageAssetId: asset.id,
      },
    });

    await accountErasureWorker.runSweep();

    const kept = await prisma.productReview.findUniqueOrThrow({ where: { id: review.id } });
    expect(kept.body).toBe("Fits well");
    expect(kept.rating).toBe(REVIEW_RATING);
    expect(await prisma.productReviewImage.count({ where: { reviewId: review.id } })).toBe(0);
    expect(await prisma.imageProcessingAsset.findUnique({ where: { id: asset.id } })).toBeNull();
    expect(deleteSpy).toHaveBeenCalledWith(ORIGINAL_KEY);
  });
});

describe("erasing a closed account's outfit builds", () => {
  const createPhoto = async (outfitId: string, uploaderId: string) => {
    const asset = await createPhotoAsset(uploaderId);
    return prisma.outfitPhoto.create({
      data: {
        outfitId,
        uploaderId,
        kind: OutfitPhotoKind.TRY_ON,
        status: OutfitPhotoStatus.READY,
        imageAssetId: asset.id,
        imageUrl: `https://cdn.outfiqe.test/${randomUUID()}.jpg`,
      },
    });
  };

  const createBuild = async (
    title: string,
    members: { userId: string; role: OutfitMemberRole }[],
  ) =>
    prisma.outfit.create({
      data: { title, members: { create: members } },
    });

  it("passes ownership of a shared build to the longest-standing member and removes the leaver's photos", async () => {
    const closed = await createClosedAccountPastReopenWindow();
    const longStanding = await createPlainUser("Long", `lo-${randomUUID().slice(0, 8)}`);
    const newcomer = await createPlainUser("New", `ne-${randomUUID().slice(0, 8)}`);
    const build = await createBuild("Team build", [
      { userId: closed.userId, role: OutfitMemberRole.OWNER },
    ]);
    await prisma.outfitMember.create({
      data: {
        outfitId: build.id,
        userId: longStanding.id,
        role: OutfitMemberRole.EDITOR,
        joinedAt: new Date(Date.now() - 100_000),
      },
    });
    await prisma.outfitMember.create({
      data: { outfitId: build.id, userId: newcomer.id, role: OutfitMemberRole.EDITOR },
    });
    await createPhoto(build.id, closed.userId);
    const othersPhoto = await createPhoto(build.id, longStanding.id);

    await accountErasureWorker.runSweep();

    const members = await prisma.outfitMember.findMany({ where: { outfitId: build.id } });
    expect(members.map(({ userId }) => userId).sort()).toEqual(
      [longStanding.id, newcomer.id].sort(),
    );
    expect(members.find(({ userId }) => userId === longStanding.id)?.role).toBe(
      OutfitMemberRole.OWNER,
    );
    const photos = await prisma.outfitPhoto.findMany({ where: { outfitId: build.id } });
    expect(photos.map(({ id }) => id)).toEqual([othersPhoto.id]);
    const survivingBuild = await prisma.outfit.findUniqueOrThrow({ where: { id: build.id } });
    expect(survivingBuild.title).toBe("Team build");
    expect(survivingBuild.erasedAt).toBeNull();
  });

  it("leaves a shared build when the closed person was only an editor", async () => {
    const closed = await createClosedAccountPastReopenWindow();
    const owner = await createPlainUser("Owner", `ow-${randomUUID().slice(0, 8)}`);
    const build = await createBuild("Owner's build", [
      { userId: owner.id, role: OutfitMemberRole.OWNER },
      { userId: closed.userId, role: OutfitMemberRole.EDITOR },
    ]);

    await accountErasureWorker.runSweep();

    const members = await prisma.outfitMember.findMany({ where: { outfitId: build.id } });
    expect(members).toHaveLength(1);
    expect(members[0]).toMatchObject({ userId: owner.id, role: OutfitMemberRole.OWNER });
  });

  it("empties a solo build but keeps it as a tombstone with other people's comments", async () => {
    const closed = await createClosedAccountPastReopenWindow();
    const visitor = await createPlainUser("Visitor", `vi-${randomUUID().slice(0, 8)}`);
    const build = await createBuild("My private build", [
      { userId: closed.userId, role: OutfitMemberRole.OWNER },
    ]);
    await createPhoto(build.id, closed.userId);
    await prisma.outfitComment.create({
      data: { outfitId: build.id, userId: visitor.id, body: "Great build" },
    });

    await accountErasureWorker.runSweep();

    const tombstone = await prisma.outfit.findUniqueOrThrow({ where: { id: build.id } });
    expect(tombstone.title).toBeNull();
    expect(tombstone.removedAt).not.toBeNull();
    expect(tombstone.erasedAt).not.toBeNull();
    expect(await prisma.outfitPhoto.count({ where: { outfitId: build.id } })).toBe(0);
    expect(await prisma.outfitComment.count({ where: { outfitId: build.id } })).toBe(1);
    expect(await prisma.outfitMember.count({ where: { outfitId: build.id } })).toBe(0);
  });
});

describe("pausing an erasure while something of the account is reported", () => {
  const createReportableBuild = (userId: string) =>
    prisma.outfit.create({
      data: {
        title: "Reported build",
        members: { create: [{ userId, role: OutfitMemberRole.OWNER }] },
      },
    });

  const reportTarget = (targetType: ContentReportTarget, targetId: string) =>
    prisma.contentReport.create({
      data: { targetType, targetId, reason: ContentReportReason.OTHER },
    });

  const resolveReports = () =>
    prisma.contentReport.updateMany({
      data: { status: ContentReportStatus.ACTIONED, resolvedAt: new Date() },
    });

  const createReportedItem = async (
    targetType: ContentReportTarget,
    userId: string,
  ): Promise<string> => {
    const author = await createPlainUser("Author", `au-${randomUUID().slice(0, 8)}`);
    switch (targetType) {
      case ContentReportTarget.CREATOR_LOOK:
        return (await createLook(userId, "Reported look")).id;
      case ContentReportTarget.CREATOR_LOOK_COMMENT: {
        const look = await createLook(author.id, "Someone else's post");
        return (
          await prisma.creatorLookComment.create({
            data: { creatorLookId: look.id, userId, body: "Reported comment" },
          })
        ).id;
      }
      case ContentReportTarget.OUTFIT_BUILD:
        return (await createReportableBuild(userId)).id;
      case ContentReportTarget.OUTFIT_BUILD_COMMENT: {
        const build = await createReportableBuild(author.id);
        return (
          await prisma.outfitComment.create({
            data: { outfitId: build.id, userId, body: "Reported comment" },
          })
        ).id;
      }
      case ContentReportTarget.OUTFIT_PHOTO: {
        const build = await createReportableBuild(author.id);
        const asset = await createPhotoAsset(userId);
        return (
          await prisma.outfitPhoto.create({
            data: {
              outfitId: build.id,
              uploaderId: userId,
              kind: OutfitPhotoKind.TRY_ON,
              status: OutfitPhotoStatus.READY,
              imageAssetId: asset.id,
              imageUrl: `https://cdn.outfiqe.test/${randomUUID()}.jpg`,
            },
          })
        ).id;
      }
      case ContentReportTarget.PRODUCT:
        return (await createApprovedProduct("Brand product")).id;
      default: {
        const unhandledTargetType: never = targetType;
        throw new Error(`Unhandled report target: ${unhandledTargetType}`);
      }
    }
  };

  const reportableTargets = [
    ContentReportTarget.CREATOR_LOOK,
    ContentReportTarget.CREATOR_LOOK_COMMENT,
    ContentReportTarget.OUTFIT_BUILD,
    ContentReportTarget.OUTFIT_BUILD_COMMENT,
    ContentReportTarget.OUTFIT_PHOTO,
  ];

  it.each(reportableTargets)(
    "does not claim the account while a reported %s is open, and erases it once resolved",
    async (targetType) => {
      const closed = await createClosedAccountPastReopenWindow();
      const ownPost = await createLook(closed.userId, "Ordinary look");
      const targetId = await createReportedItem(targetType, closed.userId);
      await reportTarget(targetType, targetId);

      await accountErasureWorker.runSweep();

      const closure = await prisma.accountClosureRequest.findFirstOrThrow({
        where: { userId: closed.userId },
      });
      expect(closure.erasureClaimedAt).toBeNull();
      expect(
        (await prisma.creatorLook.findUniqueOrThrow({ where: { id: ownPost.id } })).caption,
      ).toBe("Ordinary look");

      await resolveReports();
      await accountErasureWorker.runSweep();

      expect(
        (await prisma.user.findUniqueOrThrow({ where: { id: closed.userId } })).accountStatus,
      ).toBe(AccountStatus.ERASED);
      expect(
        (await prisma.creatorLook.findUniqueOrThrow({ where: { id: ownPost.id } })).erasedAt,
      ).not.toBeNull();
    },
  );

  it("does not wait for a report on a brand's product", async () => {
    const closed = await createClosedAccountPastReopenWindow();
    const productId = await createReportedItem(ContentReportTarget.PRODUCT, closed.userId);
    await reportTarget(ContentReportTarget.PRODUCT, productId);

    await accountErasureWorker.runSweep();

    expect(
      (await prisma.user.findUniqueOrThrow({ where: { id: closed.userId } })).accountStatus,
    ).toBe(AccountStatus.ERASED);
  });

  it("pauses at the next content step when a report appears after the claim, then resumes", async () => {
    const closed = await createClosedAccountPastReopenWindow();
    const look = await createLook(closed.userId, "Looks fine");
    const closure = await prisma.accountClosureRequest.findFirstOrThrow({
      where: { userId: closed.userId },
    });
    await prisma.$transaction((tx) =>
      accountErasureRepository.claim(
        { requestId: closure.id, userId: closed.userId, now: new Date() },
        tx,
      ),
    );
    await reportTarget(ContentReportTarget.CREATOR_LOOK, look.id);

    await accountErasureWorker.runSweep();

    const paused = await prisma.accountClosureRequest.findUniqueOrThrow({
      where: { id: closure.id },
      include: { erasureSteps: true },
    });
    expect(paused.erasureStatus).toBe(AccountErasureStatus.PAUSED);
    expect(paused.erasureSteps.every(({ attempts }) => attempts === 0)).toBe(true);
    expect(
      (await prisma.creatorLook.findUniqueOrThrow({ where: { id: look.id } })).erasedAt,
    ).toBeNull();
    expect(
      (await prisma.user.findUniqueOrThrow({ where: { id: closed.userId } })).accountStatus,
    ).toBe(AccountStatus.ERASURE_PENDING);

    await resolveReports();
    await accountErasureWorker.runSweep();

    expect(
      (await prisma.accountClosureRequest.findUniqueOrThrow({ where: { id: closure.id } }))
        .erasureStatus,
    ).toBe(AccountErasureStatus.COMPLETED);
    expect(
      (await prisma.user.findUniqueOrThrow({ where: { id: closed.userId } })).accountStatus,
    ).toBe(AccountStatus.ERASED);
  });

  it("keeps the identity record unchanged while a report is open", async () => {
    const closed = await createClosedAccountPastReopenWindow();
    const closure = await prisma.accountClosureRequest.findFirstOrThrow({
      where: { userId: closed.userId },
    });
    await prisma.$transaction((tx) =>
      accountErasureRepository.claim(
        { requestId: closure.id, userId: closed.userId, now: new Date() },
        tx,
      ),
    );
    const look = await createLook(closed.userId, "Late report");
    await reportTarget(ContentReportTarget.CREATOR_LOOK, look.id);

    await accountErasureWorker.runSweep();

    expect(await prisma.closedAccountIdentity.count({ where: { userId: closed.userId } })).toBe(0);
    expect((await prisma.user.findUniqueOrThrow({ where: { id: closed.userId } })).email).toBe(
      closed.email,
    );
  });
});

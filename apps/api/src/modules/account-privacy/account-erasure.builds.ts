import { prisma } from "#db/prisma.js";
import { LegalHoldTarget, OutfitMemberRole } from "#generated/prisma/enums.js";
import { lockHoldableRows } from "#modules/legal-holds/legal-holds.locks.js";
import type { DbClient } from "#types/db.types.js";

import { retireImageAssets } from "./account-erasure.assets.js";
import { lockAccountThenCheckHold } from "./account-erasure.holds.js";
import {
  ERASURE_CONTENT_BATCH_SIZE,
  ERASURE_STEP_RESULT,
  type ErasureStepResult,
} from "./account-privacy.constants.js";

const NOTHING = 0;

type BuildTarget = { userId: string; closureRequestId: string };

const erasePhotos = async (
  tx: DbClient,
  closureRequestId: string,
  photos: { id: string; imageAssetId: string; imageUrl: string }[],
): Promise<void> => {
  if (photos.length === NOTHING) return;
  await tx.outfitPhoto.deleteMany({ where: { id: { in: photos.map(({ id }) => id) } } });
  await retireImageAssets(tx, {
    closureRequestId,
    assetIds: photos.map(({ imageAssetId }) => imageAssetId),
    publicUrls: photos.map(({ imageUrl }) => imageUrl),
  });
};

const leaveBuild = (
  { userId, closureRequestId }: BuildTarget,
  outfitId: string,
  role: OutfitMemberRole,
): Promise<ErasureStepResult> =>
  prisma.$transaction(async (tx) => {
    const isHeld = await lockAccountThenCheckHold(userId, tx);
    if (isHeld) return ERASURE_STEP_RESULT.WAITING;
    await lockHoldableRows(tx, LegalHoldTarget.OUTFIT_BUILD, [outfitId]);

    const successor = await tx.outfitMember.findFirst({
      where: { outfitId, userId: { not: userId } },
      orderBy: [{ joinedAt: "asc" }, { userId: "asc" }],
      select: { userId: true },
    });
    const isSoloBuild = successor === null;

    const photos = await tx.outfitPhoto.findMany({
      where: { outfitId, ...(isSoloBuild ? {} : { uploaderId: userId }) },
      select: { id: true, imageAssetId: true, imageUrl: true },
    });
    await erasePhotos(tx, closureRequestId, photos);

    if (isSoloBuild) {
      const now = new Date();
      await tx.outfit.updateMany({
        where: { id: outfitId, removedAt: null },
        data: { removedAt: now },
      });
      await tx.outfit.update({
        where: { id: outfitId },
        data: { title: null, erasedAt: now },
      });
    }
    await tx.outfitMember.delete({ where: { outfitId_userId: { outfitId, userId } } });
    if (role === OutfitMemberRole.OWNER && successor) {
      await tx.outfitMember.update({
        where: { outfitId_userId: { outfitId, userId: successor.userId } },
        data: { role: OutfitMemberRole.OWNER },
      });
    }
    return ERASURE_STEP_RESULT.DONE;
  });

const eraseRemainingPhotos = async ({
  userId,
  closureRequestId,
}: BuildTarget): Promise<ErasureStepResult> => {
  let lastPhotoId: string | undefined;
  for (;;) {
    const photoIds = await prisma.outfitPhoto.findMany({
      where: {
        uploaderId: userId,
        outfit: { members: { none: { userId } } },
        ...(lastPhotoId ? { id: { gt: lastPhotoId } } : {}),
      },
      orderBy: { id: "asc" },
      take: ERASURE_CONTENT_BATCH_SIZE,
      select: { id: true },
    });
    if (photoIds.length === NOTHING) return ERASURE_STEP_RESULT.DONE;
    const isHeld = await prisma.$transaction(async (tx) => {
      if (await lockAccountThenCheckHold(userId, tx)) return true;
      await lockHoldableRows(
        tx,
        LegalHoldTarget.OUTFIT_PHOTO,
        photoIds.map(({ id }) => id),
      );
      const photos = await tx.outfitPhoto.findMany({
        where: { id: { in: photoIds.map(({ id }) => id) } },
        select: { id: true, imageAssetId: true, imageUrl: true },
      });
      await erasePhotos(tx, closureRequestId, photos);
      return false;
    });
    if (isHeld) return ERASURE_STEP_RESULT.WAITING;
    if (photoIds.length < ERASURE_CONTENT_BATCH_SIZE) return ERASURE_STEP_RESULT.DONE;
    lastPhotoId = photoIds.at(-1)?.id;
  }
};

export const eraseBuildParticipation = async (target: BuildTarget): Promise<ErasureStepResult> => {
  let lastOutfitId: string | undefined;
  for (;;) {
    const memberships = await prisma.outfitMember.findMany({
      where: {
        userId: target.userId,
        ...(lastOutfitId ? { outfitId: { gt: lastOutfitId } } : {}),
      },
      orderBy: { outfitId: "asc" },
      take: ERASURE_CONTENT_BATCH_SIZE,
      select: { outfitId: true, role: true },
    });
    for (const { outfitId, role } of memberships) {
      const result = await leaveBuild(target, outfitId, role);
      if (result === ERASURE_STEP_RESULT.WAITING) return result;
    }
    if (memberships.length < ERASURE_CONTENT_BATCH_SIZE) break;
    lastOutfitId = memberships.at(-1)?.outfitId;
  }
  return eraseRemainingPhotos(target);
};

import { prisma } from "#db/prisma.js";
import { ErasureDeferralTarget, OutfitMemberRole } from "#generated/prisma/enums.js";
import type { DbClient } from "#types/db.types.js";

import { retireImageAssets } from "./account-erasure.assets.js";
import { findBlockedTargets, recordDeferrals } from "./account-erasure.deferrals.js";
import { ERASURE_CONTENT_BATCH_SIZE } from "./account-privacy.constants.js";

const NOTHING = 0;

type BuildTarget = { userId: string; closureRequestId: string };

const erasePhotos = async (
  tx: DbClient,
  closureRequestId: string,
  photos: { id: string; imageAssetId: string; imageUrl: string }[],
): Promise<void> => {
  const blockedPhotos = await findBlockedTargets(
    tx,
    ErasureDeferralTarget.OUTFIT_PHOTO,
    photos.map(({ id }) => id),
  );
  await recordDeferrals(tx, {
    closureRequestId,
    targetType: ErasureDeferralTarget.OUTFIT_PHOTO,
    blocked: blockedPhotos,
  });
  const erasablePhotos = photos.filter(({ id }) => !blockedPhotos.has(id));
  if (erasablePhotos.length === NOTHING) return;
  await tx.outfitPhoto.deleteMany({ where: { id: { in: erasablePhotos.map(({ id }) => id) } } });
  await retireImageAssets(tx, {
    closureRequestId,
    assetIds: erasablePhotos.map(({ imageAssetId }) => imageAssetId),
    publicUrls: erasablePhotos.map(({ imageUrl }) => imageUrl),
  });
};

const leaveBuild = (
  { userId, closureRequestId }: BuildTarget,
  outfitId: string,
  role: OutfitMemberRole,
): Promise<void> =>
  prisma.$transaction(async (tx) => {
    const blockedBuilds = await findBlockedTargets(tx, ErasureDeferralTarget.OUTFIT_BUILD, [
      outfitId,
    ]);
    if (blockedBuilds.has(outfitId)) {
      await recordDeferrals(tx, {
        closureRequestId,
        targetType: ErasureDeferralTarget.OUTFIT_BUILD,
        blocked: blockedBuilds,
      });
      return;
    }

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
      await tx.outfitComment.deleteMany({ where: { outfitId } });
      await tx.outfit.updateMany({
        where: { id: outfitId, removedAt: null },
        data: { removedAt: now },
      });
      await tx.outfit.update({
        where: { id: outfitId },
        data: { title: null, commentCount: NOTHING, erasedAt: now },
      });
    }
    await tx.outfitMember.delete({ where: { outfitId_userId: { outfitId, userId } } });
    if (role === OutfitMemberRole.OWNER && successor) {
      await tx.outfitMember.update({
        where: { outfitId_userId: { outfitId, userId: successor.userId } },
        data: { role: OutfitMemberRole.OWNER },
      });
    }
  });

const eraseRemainingPhotos = async ({ userId, closureRequestId }: BuildTarget): Promise<void> => {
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
    if (photoIds.length === NOTHING) return;
    await prisma.$transaction(async (tx) => {
      const photos = await tx.outfitPhoto.findMany({
        where: { id: { in: photoIds.map(({ id }) => id) } },
        select: { id: true, imageAssetId: true, imageUrl: true },
      });
      await erasePhotos(tx, closureRequestId, photos);
    });
    if (photoIds.length < ERASURE_CONTENT_BATCH_SIZE) return;
    lastPhotoId = photoIds.at(-1)?.id;
  }
};

export const eraseBuildParticipation = async (target: BuildTarget): Promise<void> => {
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
    for (const { outfitId, role } of memberships) await leaveBuild(target, outfitId, role);
    if (memberships.length < ERASURE_CONTENT_BATCH_SIZE) break;
    lastOutfitId = memberships.at(-1)?.outfitId;
  }
  await eraseRemainingPhotos(target);
};

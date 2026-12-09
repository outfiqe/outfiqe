import { prisma } from "#db/prisma.js";
import {
  ContentReportStatus,
  ContentReportTarget,
  OutfitMemberRole,
} from "#generated/prisma/enums.js";
import type { DbClient } from "#types/db.types.js";

import { retireImageAssets } from "./account-erasure.assets.js";
import { ERASURE_CONTENT_BATCH_SIZE } from "./account-privacy.constants.js";

const NOTHING = 0;

type BuildTarget = { userId: string; closureRequestId: string };

const findReportedTargetIds = async (
  tx: DbClient,
  targetType: ContentReportTarget,
  targetIds: string[],
): Promise<Set<string>> => {
  const reports = await tx.contentReport.findMany({
    where: { targetType, status: ContentReportStatus.OPEN, targetId: { in: targetIds } },
    select: { targetId: true },
  });
  return new Set(reports.map(({ targetId }) => targetId));
};

const leaveBuild = (
  { userId, closureRequestId }: BuildTarget,
  outfitId: string,
  role: OutfitMemberRole,
): Promise<void> =>
  prisma.$transaction(async (tx) => {
    const reportedBuilds = await findReportedTargetIds(tx, ContentReportTarget.OUTFIT_BUILD, [
      outfitId,
    ]);
    if (reportedBuilds.has(outfitId)) return;

    const successor = await tx.outfitMember.findFirst({
      where: { outfitId, userId: { not: userId } },
      orderBy: [{ joinedAt: "asc" }, { userId: "asc" }],
      select: { userId: true },
    });
    const isSoloBuild = successor === null;

    if (role === OutfitMemberRole.OWNER && successor) {
      await tx.outfitMember.update({
        where: { outfitId_userId: { outfitId, userId: successor.userId } },
        data: { role: OutfitMemberRole.OWNER },
      });
    }

    const photos = await tx.outfitPhoto.findMany({
      where: { outfitId, ...(isSoloBuild ? {} : { uploaderId: userId }) },
      select: { id: true, imageAssetId: true, imageUrl: true },
    });
    const reportedPhotoIds = await findReportedTargetIds(
      tx,
      ContentReportTarget.OUTFIT_PHOTO,
      photos.map(({ id }) => id),
    );
    const erasablePhotos = photos.filter(({ id }) => !reportedPhotoIds.has(id));
    await tx.outfitPhoto.deleteMany({ where: { id: { in: erasablePhotos.map(({ id }) => id) } } });
    await retireImageAssets(tx, {
      closureRequestId,
      assetIds: erasablePhotos.map(({ imageAssetId }) => imageAssetId),
      publicUrls: erasablePhotos.map(({ imageUrl }) => imageUrl),
    });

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
  });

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
    if (memberships.length < ERASURE_CONTENT_BATCH_SIZE) return;
    lastOutfitId = memberships.at(-1)?.outfitId;
  }
};

import { prisma } from "#db/prisma.js";
import {
  ContentReportStatus,
  ContentReportTarget,
  ErasureDeferralReason,
  ErasureDeferralResolution,
  ErasureDeferralTarget,
} from "#generated/prisma/enums.js";
import { lockHoldableRows } from "#modules/legal-holds/legal-holds.locks.js";
import { legalHoldRepository } from "#modules/legal-holds/legal-holds.repository.js";
import type { DbClient } from "#types/db.types.js";

import { ERASURE_CONTENT_BATCH_SIZE } from "./account-privacy.constants.js";

const NOTHING = 0;

const REPORT_TARGET_OF: Record<ErasureDeferralTarget, ContentReportTarget> = {
  [ErasureDeferralTarget.CREATOR_LOOK]: ContentReportTarget.CREATOR_LOOK,
  [ErasureDeferralTarget.OUTFIT_BUILD]: ContentReportTarget.OUTFIT_BUILD,
  [ErasureDeferralTarget.OUTFIT_PHOTO]: ContentReportTarget.OUTFIT_PHOTO,
};

export type BlockedTargets = Map<string, ErasureDeferralReason>;

export const findBlockedTargets = async (
  tx: DbClient,
  targetType: ErasureDeferralTarget,
  targetIds: string[],
): Promise<BlockedTargets> => {
  const blocked: BlockedTargets = new Map();
  if (targetIds.length === NOTHING) return blocked;

  await lockHoldableRows(tx, targetType, targetIds);
  const openReports = await tx.contentReport.findMany({
    where: {
      targetType: REPORT_TARGET_OF[targetType],
      status: ContentReportStatus.OPEN,
      targetId: { in: targetIds },
    },
    select: { targetId: true },
  });
  for (const { targetId } of openReports) blocked.set(targetId, ErasureDeferralReason.OPEN_REPORT);

  const heldTargetIds = await legalHoldRepository.findActiveHeldTargetIds(
    tx,
    targetType,
    targetIds,
  );
  for (const targetId of heldTargetIds) blocked.set(targetId, ErasureDeferralReason.LEGAL_HOLD);
  return blocked;
};

export const recordDeferrals = async (
  tx: DbClient,
  {
    closureRequestId,
    targetType,
    blocked,
  }: { closureRequestId: string; targetType: ErasureDeferralTarget; blocked: BlockedTargets },
): Promise<void> => {
  const checkedAt = new Date();
  for (const [targetId, reason] of blocked) {
    await tx.erasureDeferral.upsert({
      where: {
        closureRequestId_targetType_targetId: { closureRequestId, targetType, targetId },
      },
      create: { closureRequestId, targetType, targetId, reason },
      update: { reason, lastCheckedAt: checkedAt },
    });
  }
};

const settleDeferral = (id: string, resolution: ErasureDeferralResolution) =>
  prisma.erasureDeferral.update({
    where: { id },
    data: { resolution, resolvedAt: new Date(), lastCheckedAt: new Date() },
  });

const findResolution = async (
  userId: string,
  { targetType, targetId }: { targetType: ErasureDeferralTarget; targetId: string },
): Promise<ErasureDeferralResolution | null> => {
  switch (targetType) {
    case ErasureDeferralTarget.CREATOR_LOOK: {
      const post = await prisma.creatorLook.findUnique({
        where: { id: targetId },
        select: { erasedAt: true },
      });
      if (!post) return ErasureDeferralResolution.TARGET_ALREADY_REMOVED;
      return post.erasedAt ? ErasureDeferralResolution.ERASED : null;
    }
    case ErasureDeferralTarget.OUTFIT_BUILD: {
      const build = await prisma.outfit.findUnique({
        where: { id: targetId },
        select: { id: true },
      });
      if (!build) return ErasureDeferralResolution.TARGET_ALREADY_REMOVED;
      const membership = await prisma.outfitMember.findUnique({
        where: { outfitId_userId: { outfitId: targetId, userId } },
        select: { userId: true },
      });
      return membership ? null : ErasureDeferralResolution.ERASED;
    }
    case ErasureDeferralTarget.OUTFIT_PHOTO: {
      const photo = await prisma.outfitPhoto.findUnique({
        where: { id: targetId },
        select: { id: true },
      });
      return photo ? null : ErasureDeferralResolution.ERASED;
    }
    default: {
      const unhandledTargetType: never = targetType;
      throw new Error(`Unhandled deferral target: ${unhandledTargetType}`);
    }
  }
};

const refreshStillDeferred = async (
  deferrals: { id: string; targetType: ErasureDeferralTarget; targetId: string }[],
): Promise<void> => {
  for (const { id, targetType, targetId } of deferrals) {
    await prisma.$transaction(async (tx) => {
      const blocked = await findBlockedTargets(tx, targetType, [targetId]);
      await tx.erasureDeferral.update({
        where: { id },
        data: {
          lastCheckedAt: new Date(),
          ...(blocked.has(targetId) ? { reason: blocked.get(targetId) } : {}),
        },
      });
    });
  }
};

export const reconcileDeferrals = async (
  userId: string,
  closureRequestId: string,
): Promise<number> => {
  let unresolvedCount = NOTHING;
  let cursor: string | undefined;
  for (;;) {
    const deferrals = await prisma.erasureDeferral.findMany({
      where: { closureRequestId, resolvedAt: null },
      orderBy: { id: "asc" },
      take: ERASURE_CONTENT_BATCH_SIZE,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
      select: { id: true, targetType: true, targetId: true },
    });
    const stillDeferred: typeof deferrals = [];
    for (const deferral of deferrals) {
      const resolution = await findResolution(userId, deferral);
      if (resolution) await settleDeferral(deferral.id, resolution);
      else stillDeferred.push(deferral);
    }
    await refreshStillDeferred(stillDeferred);
    unresolvedCount += stillDeferred.length;
    if (deferrals.length < ERASURE_CONTENT_BATCH_SIZE) return unresolvedCount;
    cursor = deferrals.at(-1)?.id;
  }
};

export const countUnresolvedDeferrals = (closureRequestId: string): Promise<number> =>
  prisma.erasureDeferral.count({ where: { closureRequestId, resolvedAt: null } });

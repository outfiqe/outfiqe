import { prisma } from "#db/prisma.js";
import type { LegalHoldReason } from "#generated/prisma/enums.js";
import {
  AccountErasureStepName,
  LegalHoldStatus,
  LegalHoldTarget,
} from "#generated/prisma/enums.js";
import type { DbClient } from "#types/db.types.js";

const NOTHING = 0;

type NewLegalHold = {
  targetType: LegalHoldTarget;
  targetId: string;
  reason: LegalHoldReason;
  note: string;
  reviewDueAt: Date;
  createdById: string;
};

export const legalHoldRepository = {
  async findActiveHeldTargetIds(
    client: DbClient,
    targetType: LegalHoldTarget,
    targetIds: string[],
  ): Promise<Set<string>> {
    if (targetIds.length === NOTHING) return new Set();
    const holds = await client.legalHold.findMany({
      where: { targetType, targetId: { in: targetIds }, status: LegalHoldStatus.ACTIVE },
      select: { targetId: true },
    });
    return new Set(holds.map(({ targetId }) => targetId));
  },

  async isTargetStillHoldable(
    client: DbClient,
    targetType: LegalHoldTarget,
    targetId: string,
  ): Promise<boolean> {
    switch (targetType) {
      case LegalHoldTarget.CREATOR_LOOK: {
        const post = await client.creatorLook.findUnique({
          where: { id: targetId },
          select: { erasedAt: true },
        });
        return post !== null && post.erasedAt === null;
      }
      case LegalHoldTarget.OUTFIT_BUILD: {
        const build = await client.outfit.findUnique({
          where: { id: targetId },
          select: { erasedAt: true },
        });
        return build !== null && build.erasedAt === null;
      }
      case LegalHoldTarget.OUTFIT_PHOTO: {
        const photo = await client.outfitPhoto.findUnique({
          where: { id: targetId },
          select: { id: true },
        });
        return photo !== null;
      }
      default: {
        const unhandledTargetType: never = targetType;
        throw new Error(`Unhandled legal hold target: ${unhandledTargetType}`);
      }
    }
  },

  insert(client: DbClient, newHold: NewLegalHold) {
    return client.legalHold.create({ data: newHold });
  },

  findById(holdId: string, client: DbClient = prisma) {
    return client.legalHold.findUnique({ where: { id: holdId } });
  },

  list(
    { status, cursor, take }: { status?: LegalHoldStatus; cursor?: string; take: number },
    client: DbClient = prisma,
  ) {
    return client.legalHold.findMany({
      where: { ...(status ? { status } : {}) },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    });
  },

  async extendReviewDate(holdId: string, reviewDueAt: Date, client: DbClient): Promise<boolean> {
    const { count } = await client.legalHold.updateMany({
      where: { id: holdId, status: LegalHoldStatus.ACTIVE },
      data: { reviewDueAt },
    });
    return count > NOTHING;
  },

  async release(
    holdId: string,
    release: { releasedById: string; releaseNote: string; releasedAt: Date },
    client: DbClient,
  ): Promise<boolean> {
    const { count } = await client.legalHold.updateMany({
      where: { id: holdId, status: LegalHoldStatus.ACTIVE },
      data: { status: LegalHoldStatus.RELEASED, ...release },
    });
    return count > NOTHING;
  },

  async resumeDeferredErasures(
    client: DbClient,
    targetType: LegalHoldTarget,
    targetId: string,
  ): Promise<void> {
    const deferrals = await client.erasureDeferral.findMany({
      where: { targetType, targetId, resolvedAt: null },
      select: { closureRequestId: true },
    });
    if (deferrals.length === NOTHING) return;
    await client.accountErasureStep.updateMany({
      where: {
        closureRequestId: { in: deferrals.map(({ closureRequestId }) => closureRequestId) },
        step: AccountErasureStepName.REVISIT_DEFERRED,
        doneAt: null,
      },
      data: { nextAttemptAt: null },
    });
  },
};

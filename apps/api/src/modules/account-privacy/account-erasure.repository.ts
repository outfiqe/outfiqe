import { prisma } from "#db/prisma.js";
import {
  AccountClosureStatus,
  AccountErasureStepName,
  AccountStatus,
} from "#generated/prisma/enums.js";
import type { DbClient } from "#types/db.types.js";

import { ERASURE_MAX_STEP_ATTEMPTS } from "./account-privacy.constants.js";

export const ERASURE_STEP_ORDER: AccountErasureStepName[] = [
  AccountErasureStepName.PERSONAL_EXTRAS,
  AccountErasureStepName.CONTENT_POSTS,
  AccountErasureStepName.CONTENT_COMMENTS,
  AccountErasureStepName.CONTENT_REVIEWS,
  AccountErasureStepName.CONTENT_BUILDS,
  AccountErasureStepName.FILE_DELETION,
  AccountErasureStepName.CACHE_REFRESH,
];

const NO_ROWS = 0;

export const accountErasureRepository = {
  listClaimable({ now, take }: { now: Date; take: number }, client: DbClient = prisma) {
    return client.accountClosureRequest.findMany({
      where: {
        status: AccountClosureStatus.COMPLETED,
        erasureClaimedAt: null,
        reopenableUntil: { not: null, lte: now },
        user: { accountStatus: AccountStatus.CLOSURE_REQUESTED },
      },
      orderBy: { id: "asc" },
      take,
      select: { id: true, userId: true },
    });
  },

  async claim(
    { requestId, userId, now }: { requestId: string; userId: string; now: Date },
    client: DbClient,
  ): Promise<boolean> {
    const { count } = await client.user.updateMany({
      where: { id: userId, accountStatus: AccountStatus.CLOSURE_REQUESTED },
      data: { accountStatus: AccountStatus.ERASURE_PENDING },
    });
    if (count === NO_ROWS) return false;

    await client.accountClosureRequest.update({
      where: { id: requestId },
      data: { erasureClaimedAt: now },
    });
    await client.accountErasureStep.createMany({
      data: ERASURE_STEP_ORDER.map((step) => ({ closureRequestId: requestId, step })),
      skipDuplicates: true,
    });
    return true;
  },

  listWithWorkDue(
    { now, take, cursor }: { now: Date; take: number; cursor?: string },
    client: DbClient = prisma,
  ) {
    return client.accountClosureRequest.findMany({
      where: {
        erasureClaimedAt: { not: null },
        user: { accountStatus: AccountStatus.ERASURE_PENDING },
        erasureSteps: {
          some: {
            doneAt: null,
            attempts: { lt: ERASURE_MAX_STEP_ATTEMPTS },
            OR: [{ nextAttemptAt: null }, { nextAttemptAt: { lte: now } }],
          },
        },
      },
      orderBy: { id: "asc" },
      take,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
      select: { id: true, userId: true },
    });
  },

  listSteps(closureRequestId: string, client: DbClient = prisma) {
    return client.accountErasureStep.findMany({ where: { closureRequestId } });
  },

  async markStepDone(stepId: string, doneAt: Date): Promise<void> {
    await prisma.accountErasureStep.update({
      where: { id: stepId },
      data: { doneAt, lastError: null, nextAttemptAt: null },
    });
  },

  async recordStepFailure(
    stepId: string,
    failure: { lastError: string; nextAttemptAt: Date },
  ): Promise<{ attempts: number; alertedAt: Date | null }> {
    const { attempts, alertedAt } = await prisma.accountErasureStep.update({
      where: { id: stepId },
      data: { ...failure, attempts: { increment: 1 } },
      select: { attempts: true, alertedAt: true },
    });
    return { attempts, alertedAt };
  },

  async markStepAlerted(stepId: string, alertedAt: Date): Promise<void> {
    await prisma.accountErasureStep.update({ where: { id: stepId }, data: { alertedAt } });
  },
};

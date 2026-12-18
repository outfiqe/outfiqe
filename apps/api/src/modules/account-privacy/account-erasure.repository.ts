import { prisma } from "#db/prisma.js";
import {
  AccountClosureStatus,
  AccountErasureStatus,
  AccountErasureStepName,
  AccountStatus,
} from "#generated/prisma/enums.js";
import logger from "#lib/winston.utils.js";
import type { DbClient } from "#types/db.types.js";

import { findErasureBlockers } from "./account-closure.blockers.js";
import { lockAccountThenCheckHold } from "./account-erasure.holds.js";
import {
  ERASABLE_ACCOUNT_STATUSES,
  ERASURE_MAX_STEP_ATTEMPTS,
  ERASURE_NOTICE_MAX_ATTEMPTS,
} from "./account-privacy.constants.js";

export const ERASURE_STEP_ORDER: AccountErasureStepName[] = [
  AccountErasureStepName.PERSONAL_EXTRAS,
  AccountErasureStepName.CONTENT_POSTS,
  AccountErasureStepName.CONTENT_COMMENTS,
  AccountErasureStepName.CONTENT_REVIEWS,
  AccountErasureStepName.CONTENT_BUILDS,
  AccountErasureStepName.IDENTITY_RECORD,
  AccountErasureStepName.FILE_DELETION,
  AccountErasureStepName.EXTERNAL_DELETION,
  AccountErasureStepName.CACHE_REFRESH,
  AccountErasureStepName.FINALIZE,
];

const NO_ROWS = 0;
const NO_BLOCKERS = 0;

export const accountErasureRepository = {
  listClaimable(
    { now, take, cursor }: { now: Date; take: number; cursor?: string },
    client: DbClient = prisma,
  ) {
    return client.accountClosureRequest.findMany({
      where: {
        status: AccountClosureStatus.COMPLETED,
        erasureClaimedAt: null,
        reopenableUntil: { not: null, lte: now },
        user: { accountStatus: { in: ERASABLE_ACCOUNT_STATUSES } },
      },
      orderBy: { id: "asc" },
      take,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
      select: { id: true, userId: true },
    });
  },

  async claim(
    { requestId, userId, now }: { requestId: string; userId: string; now: Date },
    client: DbClient,
  ): Promise<boolean> {
    const isHeld = await lockAccountThenCheckHold(userId, client);
    if (isHeld) return false;

    const unsettledBlockers = await findErasureBlockers(userId, client);
    if (unsettledBlockers.length > NO_BLOCKERS) {
      logger.warn(
        `Erasure of closure request ${requestId} waits on unsettled business: ${unsettledBlockers.join(", ")}`,
      );
      return false;
    }

    const { count } = await client.user.updateMany({
      where: { id: userId, accountStatus: { in: ERASABLE_ACCOUNT_STATUSES } },
      data: { accountStatus: AccountStatus.ERASURE_PENDING },
    });
    if (count === NO_ROWS) return false;

    await client.accountClosureRequest.update({
      where: { id: requestId },
      data: { erasureClaimedAt: now, erasureStatus: AccountErasureStatus.IN_PROGRESS },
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

  listNoticeDue({ take }: { take: number }, client: DbClient = prisma) {
    return client.accountClosureRequest.findMany({
      where: {
        erasureStatus: AccountErasureStatus.COMPLETED,
        erasureNoticeSentAt: null,
        erasureNoticeAttempts: { lt: ERASURE_NOTICE_MAX_ATTEMPTS },
      },
      orderBy: { id: "asc" },
      take,
      select: { id: true, userId: true },
    });
  },

  async claimNotice(requestId: string, claimedAt: Date): Promise<boolean> {
    const { count } = await prisma.accountClosureRequest.updateMany({
      where: {
        id: requestId,
        erasureStatus: AccountErasureStatus.COMPLETED,
        erasureNoticeSentAt: null,
        erasureNoticeAttempts: { lt: ERASURE_NOTICE_MAX_ATTEMPTS },
      },
      data: { erasureNoticeSentAt: claimedAt, erasureNoticeAttempts: { increment: 1 } },
    });
    return count > NO_ROWS;
  },

  async releaseNotice(requestId: string, claimedAt: Date): Promise<number> {
    await prisma.accountClosureRequest.updateMany({
      where: { id: requestId, erasureNoticeSentAt: claimedAt },
      data: { erasureNoticeSentAt: null },
    });
    const { erasureNoticeAttempts } = await prisma.accountClosureRequest.findUniqueOrThrow({
      where: { id: requestId },
      select: { erasureNoticeAttempts: true },
    });
    return erasureNoticeAttempts;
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

  async deferStep(stepId: string, nextAttemptAt: Date): Promise<void> {
    await prisma.accountErasureStep.update({ where: { id: stepId }, data: { nextAttemptAt } });
  },

  async setErasureStatus(closureRequestId: string, erasureStatus: AccountErasureStatus) {
    await prisma.accountClosureRequest.update({
      where: { id: closureRequestId },
      data: { erasureStatus },
    });
  },

  listPaused({ take, cursor }: { take: number; cursor?: string }, client: DbClient = prisma) {
    return client.accountClosureRequest.findMany({
      where: {
        erasureStatus: AccountErasureStatus.PAUSED,
        user: { accountStatus: AccountStatus.ERASURE_PENDING },
      },
      orderBy: { id: "asc" },
      take,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
      select: { id: true, userId: true },
    });
  },

  async resumePausedErasure(closureRequestId: string): Promise<void> {
    await prisma.$transaction(async (tx) => {
      await tx.accountErasureStep.updateMany({
        where: { closureRequestId, doneAt: null },
        data: { nextAttemptAt: null },
      });
      await tx.accountClosureRequest.updateMany({
        where: { id: closureRequestId, erasureStatus: AccountErasureStatus.PAUSED },
        data: { erasureStatus: AccountErasureStatus.IN_PROGRESS },
      });
    });
  },

  async markStepAlerted(stepId: string, alertedAt: Date): Promise<void> {
    await prisma.accountErasureStep.update({ where: { id: stepId }, data: { alertedAt } });
  },
};

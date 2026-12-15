import { prisma } from "#db/prisma.js";
import logger from "#lib/winston.utils.js";
import { describeError } from "#redis/redis.utils.js";
import { storage } from "#storage/storage.js";
import type { DbClient } from "#types/db.types.js";

import { isErasureHeld } from "./account-erasure.holds.js";
import {
  ERASURE_ERROR_MAX_LENGTH,
  ERASURE_STEP_RESULT,
  type ErasureStepResult,
  FILE_DELETION_BATCH_SIZE,
} from "./account-privacy.constants.js";

const NO_FILES = 0;

export const queueFilesForDeletion = async (
  closureRequestId: string,
  storageKeys: string[],
  client: DbClient = prisma,
): Promise<void> => {
  if (storageKeys.length === NO_FILES) return;
  await client.fileDeletionQueueEntry.createMany({
    data: storageKeys.map((storageKey) => ({ storageKey, closureRequestId })),
    skipDuplicates: true,
  });
};

const deleteQueuedFile = async (entry: { id: string; storageKey: string }): Promise<boolean> => {
  try {
    await storage.delete(entry.storageKey);
    await prisma.fileDeletionQueueEntry.update({
      where: { id: entry.id },
      data: { doneAt: new Date(), lastError: null },
    });
    return true;
  } catch (error) {
    logger.error(`Could not delete queued file ${entry.storageKey}: ${describeError(error)}`);
    await prisma.fileDeletionQueueEntry.update({
      where: { id: entry.id },
      data: {
        attempts: { increment: 1 },
        lastError: describeError(error).slice(0, ERASURE_ERROR_MAX_LENGTH),
      },
    });
    return false;
  }
};

export const deleteQueuedFiles = async ({
  userId,
  closureRequestId,
}: {
  userId: string;
  closureRequestId: string;
}): Promise<ErasureStepResult> => {
  if (await isErasureHeld(userId, prisma)) return ERASURE_STEP_RESULT.WAITING;

  let failedCount = NO_FILES;
  for (;;) {
    const entries = await prisma.fileDeletionQueueEntry.findMany({
      where: { closureRequestId, doneAt: null },
      orderBy: { id: "asc" },
      take: FILE_DELETION_BATCH_SIZE,
      select: { id: true, storageKey: true },
    });
    if (entries.length === NO_FILES) break;
    const outcomes = await Promise.all(entries.map(deleteQueuedFile));
    failedCount += outcomes.filter((isDeleted) => !isDeleted).length;
    if (failedCount > NO_FILES) break;
  }
  if (failedCount > NO_FILES) {
    throw new Error(`${failedCount} queued files could not be deleted`);
  }
  return ERASURE_STEP_RESULT.DONE;
};

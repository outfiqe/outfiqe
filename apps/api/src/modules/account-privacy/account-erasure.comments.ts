import { prisma } from "#db/prisma.js";

import { lockAccountThenCheckHold } from "./account-erasure.holds.js";
import {
  ERASED_COMMENT_PLACEHOLDER,
  ERASURE_STEP_RESULT,
  type ErasureStepResult,
} from "./account-privacy.constants.js";

export const eraseComments = (userId: string): Promise<ErasureStepResult> =>
  prisma.$transaction(async (tx) => {
    const isHeld = await lockAccountThenCheckHold(userId, tx);
    if (isHeld) return ERASURE_STEP_RESULT.WAITING;

    const placeholder = { body: ERASED_COMMENT_PLACEHOLDER, erasedAt: new Date() };
    await tx.creatorLookComment.updateMany({
      where: { userId, erasedAt: null },
      data: placeholder,
    });
    await tx.outfitComment.updateMany({ where: { userId, erasedAt: null }, data: placeholder });
    return ERASURE_STEP_RESULT.DONE;
  });

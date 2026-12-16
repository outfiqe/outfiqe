import { prisma } from "#db/prisma.js";

import { retireImageAssets } from "./account-erasure.assets.js";
import { lockAccountThenCheckHold } from "./account-erasure.holds.js";
import {
  ERASURE_CONTENT_BATCH_SIZE,
  ERASURE_STEP_RESULT,
  type ErasureStepResult,
} from "./account-privacy.constants.js";

type ReviewImageBatchOutcome = { isHeld: true } | { isHeld: false; erasedCount: number };

const eraseReviewImageBatch = (
  userId: string,
  closureRequestId: string,
): Promise<ReviewImageBatchOutcome> =>
  prisma.$transaction(async (tx) => {
    const isHeld = await lockAccountThenCheckHold(userId, tx);
    if (isHeld) return { isHeld: true };

    const images = await tx.productReviewImage.findMany({
      where: { review: { userId } },
      orderBy: { id: "asc" },
      take: ERASURE_CONTENT_BATCH_SIZE,
      select: { id: true, url: true, imageAssetId: true },
    });
    await tx.productReviewImage.deleteMany({ where: { id: { in: images.map(({ id }) => id) } } });
    await retireImageAssets(tx, {
      closureRequestId,
      assetIds: images.flatMap(({ imageAssetId }) => (imageAssetId ? [imageAssetId] : [])),
      publicUrls: images.map(({ url }) => url),
    });
    return { isHeld: false, erasedCount: images.length };
  });

export const eraseReviewImages = async (
  userId: string,
  closureRequestId: string,
): Promise<ErasureStepResult> => {
  for (;;) {
    const outcome = await eraseReviewImageBatch(userId, closureRequestId);
    if (outcome.isHeld) return ERASURE_STEP_RESULT.WAITING;
    if (outcome.erasedCount < ERASURE_CONTENT_BATCH_SIZE) return ERASURE_STEP_RESULT.DONE;
  }
};

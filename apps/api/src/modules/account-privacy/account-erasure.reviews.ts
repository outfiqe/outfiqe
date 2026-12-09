import { prisma } from "#db/prisma.js";

import { retireImageAssets } from "./account-erasure.assets.js";
import { ERASURE_CONTENT_BATCH_SIZE } from "./account-privacy.constants.js";

const eraseReviewImageBatch = (userId: string, closureRequestId: string): Promise<number> =>
  prisma.$transaction(async (tx) => {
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
    return images.length;
  });

export const eraseReviewImages = async (
  userId: string,
  closureRequestId: string,
): Promise<void> => {
  for (;;) {
    const erasedCount = await eraseReviewImageBatch(userId, closureRequestId);
    if (erasedCount < ERASURE_CONTENT_BATCH_SIZE) return;
  }
};

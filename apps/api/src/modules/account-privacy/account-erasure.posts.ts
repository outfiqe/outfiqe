import { prisma } from "#db/prisma.js";
import { LegalHoldTarget } from "#generated/prisma/enums.js";
import { lockHoldableRows } from "#modules/legal-holds/legal-holds.locks.js";

import { retireImageAssets } from "./account-erasure.assets.js";
import { lockAccountThenCheckHold } from "./account-erasure.holds.js";
import {
  ERASED_POST_IMAGE_URL,
  ERASURE_CONTENT_BATCH_SIZE,
  ERASURE_STEP_RESULT,
  type ErasureStepResult,
} from "./account-privacy.constants.js";

const NOTHING = 0;

type PostTarget = { userId: string; closureRequestId: string };

type PostBatchOutcome =
  { isHeld: true } | { isHeld: false; lastId: string | null; readCount: number };

const erasePostBatch = (
  { userId, closureRequestId }: PostTarget,
  cursor: string | undefined,
): Promise<PostBatchOutcome> =>
  prisma.$transaction(async (tx) => {
    const posts = await tx.creatorLook.findMany({
      where: { creatorId: userId, erasedAt: null },
      orderBy: { id: "asc" },
      take: ERASURE_CONTENT_BATCH_SIZE,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
      select: { id: true, imageUrl: true, images: { select: { url: true, imageAssetId: true } } },
    });
    const postIds = posts.map(({ id }) => id);
    const lastId = posts.at(-1)?.id ?? null;

    const isHeld = await lockAccountThenCheckHold(userId, tx);
    if (isHeld) return { isHeld: true };
    await lockHoldableRows(tx, LegalHoldTarget.CREATOR_LOOK, postIds);
    if (postIds.length === NOTHING) return { isHeld: false, lastId, readCount: posts.length };

    const images = posts.flatMap((post) => post.images);
    const now = new Date();
    const ofErasedPosts = { creatorLookId: { in: postIds } };
    await tx.creatorLookImage.deleteMany({ where: ofErasedPosts });
    await tx.creatorLookHashtag.deleteMany({ where: ofErasedPosts });
    await retireImageAssets(tx, {
      closureRequestId,
      assetIds: images.flatMap(({ imageAssetId }) => (imageAssetId ? [imageAssetId] : [])),
      publicUrls: [...images.map(({ url }) => url), ...posts.map(({ imageUrl }) => imageUrl)],
    });
    await tx.creatorLook.updateMany({
      where: { id: { in: postIds }, deletedAt: null },
      data: { deletedAt: now },
    });
    await tx.creatorLook.updateMany({
      where: { id: { in: postIds } },
      data: { imageUrl: ERASED_POST_IMAGE_URL, caption: null, erasedAt: now },
    });
    return { isHeld: false, lastId, readCount: posts.length };
  });

export const erasePosts = async (target: PostTarget): Promise<ErasureStepResult> => {
  let cursor: string | undefined;
  for (;;) {
    const outcome = await erasePostBatch(target, cursor);
    if (outcome.isHeld) return ERASURE_STEP_RESULT.WAITING;
    const { lastId, readCount } = outcome;
    if (readCount < ERASURE_CONTENT_BATCH_SIZE || !lastId) return ERASURE_STEP_RESULT.DONE;
    cursor = lastId;
  }
};

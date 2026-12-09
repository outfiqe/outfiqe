import { prisma } from "#db/prisma.js";
import { ContentReportStatus, ContentReportTarget } from "#generated/prisma/enums.js";

import { retireImageAssets } from "./account-erasure.assets.js";
import { ERASED_POST_IMAGE_URL, ERASURE_CONTENT_BATCH_SIZE } from "./account-privacy.constants.js";

const NOTHING = 0;

type PostTarget = { userId: string; closureRequestId: string };

const erasePostBatch = (
  { userId, closureRequestId }: PostTarget,
  cursor: string | undefined,
): Promise<{ lastId: string | null; readCount: number }> =>
  prisma.$transaction(async (tx) => {
    const posts = await tx.creatorLook.findMany({
      where: { creatorId: userId, erasedAt: null },
      orderBy: { id: "asc" },
      take: ERASURE_CONTENT_BATCH_SIZE,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
      select: { id: true, imageUrl: true, images: { select: { url: true, imageAssetId: true } } },
    });
    const postIds = posts.map(({ id }) => id);
    const reportedPosts = await tx.contentReport.findMany({
      where: {
        targetType: ContentReportTarget.CREATOR_LOOK,
        status: ContentReportStatus.OPEN,
        targetId: { in: postIds },
      },
      select: { targetId: true },
    });
    const reportedPostIds = new Set(reportedPosts.map(({ targetId }) => targetId));
    const erasablePosts = posts.filter(({ id }) => !reportedPostIds.has(id));
    const erasablePostIds = erasablePosts.map(({ id }) => id);
    const lastId = posts.at(-1)?.id ?? null;
    if (erasablePostIds.length === NOTHING) return { lastId, readCount: posts.length };

    const images = erasablePosts.flatMap((post) => post.images);
    const now = new Date();
    const ofErasedPosts = { creatorLookId: { in: erasablePostIds } };
    await tx.creatorLookImage.deleteMany({ where: ofErasedPosts });
    await tx.creatorLookHashtag.deleteMany({ where: ofErasedPosts });
    await tx.creatorLookLike.deleteMany({ where: ofErasedPosts });
    await tx.creatorLookSave.deleteMany({ where: ofErasedPosts });
    await tx.creatorLookComment.deleteMany({ where: ofErasedPosts });
    await tx.creatorLookView.deleteMany({ where: ofErasedPosts });
    await retireImageAssets(tx, {
      closureRequestId,
      assetIds: images.flatMap(({ imageAssetId }) => (imageAssetId ? [imageAssetId] : [])),
      publicUrls: [
        ...images.map(({ url }) => url),
        ...erasablePosts.map(({ imageUrl }) => imageUrl),
      ],
    });
    await tx.creatorLook.updateMany({
      where: { id: { in: erasablePostIds }, deletedAt: null },
      data: { deletedAt: now },
    });
    await tx.creatorLook.updateMany({
      where: { id: { in: erasablePostIds } },
      data: {
        imageUrl: ERASED_POST_IMAGE_URL,
        caption: null,
        likeCount: NOTHING,
        commentCount: NOTHING,
        saveCount: NOTHING,
        viewCount: NOTHING,
        erasedAt: now,
      },
    });
    return { lastId, readCount: posts.length };
  });

export const erasePosts = async (target: PostTarget): Promise<void> => {
  let cursor: string | undefined;
  for (;;) {
    const { lastId, readCount } = await erasePostBatch(target, cursor);
    if (readCount < ERASURE_CONTENT_BATCH_SIZE || !lastId) return;
    cursor = lastId;
  }
};

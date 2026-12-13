import { PUBLIC_BUILD_SORT, type PublicBuildSort } from "@outfiqe/utils";

import { VISIBLE_PERSON_WHERE } from "#constants/person-visibility.constants.js";
import { prisma } from "#db/prisma.js";
import { Prisma } from "#generated/prisma/client.js";
import { OutfitMemberRole, OutfitStatus, OutfitVisibility } from "#generated/prisma/enums.js";
import { visiblePersonSql } from "#lib/person-visibility.utils.js";
import type { DbClient } from "#types/db.types.js";

import { HIDDEN_OWNER_MEMBER_WHERE } from "../outfit.query-helpers.js";

const COMMENT_NOT_DELETED = false;
const COMMENT_DELETED = true;

const NO_STOCK = 0;
const ONE = 1;
const NO_ROWS = 0;

export type PublicBuildFilters = {
  categorySlug?: string;
  minPrice?: number;
  maxPrice?: number;
  isInStockOnly: boolean;
  contributorId?: string;
  brandId?: string;
  sort: PublicBuildSort;
};

export type PublicFeedCursor = { sort: PublicBuildSort; value: string; id: string };

export type PublicFeedRow = { id: string; madePublicAt: Date; likeCount: number; total: number };

const FEED_ORDER: Record<PublicBuildSort, Prisma.Sql> = {
  [PUBLIC_BUILD_SORT.NEWEST]: Prisma.sql`o.made_public_at DESC, o.id DESC`,
  [PUBLIC_BUILD_SORT.MOST_CHERIQED]: Prisma.sql`o.like_count DESC, o.id DESC`,
  [PUBLIC_BUILD_SORT.PRICE_LOW]: Prisma.sql`s.total ASC, o.id ASC`,
  [PUBLIC_BUILD_SORT.PRICE_HIGH]: Prisma.sql`s.total DESC, o.id DESC`,
};

const FEED_AFTER_CURSOR: Record<PublicBuildSort, (cursor: PublicFeedCursor) => Prisma.Sql> = {
  [PUBLIC_BUILD_SORT.NEWEST]: ({ value, id }) =>
    Prisma.sql`(o.made_public_at, o.id) < (${value}::timestamp, ${id}::uuid)`,
  [PUBLIC_BUILD_SORT.MOST_CHERIQED]: ({ value, id }) =>
    Prisma.sql`(o.like_count, o.id) < (${Number(value)}::int, ${id}::uuid)`,
  [PUBLIC_BUILD_SORT.PRICE_LOW]: ({ value, id }) =>
    Prisma.sql`(s.total, o.id) > (${Number(value)}::int, ${id}::uuid)`,
  [PUBLIC_BUILD_SORT.PRICE_HIGH]: ({ value, id }) =>
    Prisma.sql`(s.total, o.id) < (${Number(value)}::int, ${id}::uuid)`,
};

const commentAuthorSelect = {
  id: true,
  name: true,
  handle: true,
  avatarUrl: true,
  accountStatus: true,
} as const satisfies Prisma.UserSelect;

const VISIBLE_COMMENT_WHERE = {
  deletedAt: null,
  user: VISIBLE_PERSON_WHERE,
} as const satisfies Prisma.OutfitCommentWhereInput;

const commentInclude = {
  user: { select: commentAuthorSelect },
  _count: { select: { replies: { where: VISIBLE_COMMENT_WHERE } } },
} as const satisfies Prisma.OutfitCommentInclude;

export type OutfitCommentRow = Prisma.OutfitCommentGetPayload<{ include: typeof commentInclude }>;

const optionalCondition = (isActive: boolean, condition: Prisma.Sql): Prisma.Sql =>
  isActive ? Prisma.sql`AND ${condition}` : Prisma.empty;

export const outfitSocialRepository = {
  async listPublicBuildIds(
    filters: PublicBuildFilters,
    cursor: PublicFeedCursor | undefined,
    take: number,
  ): Promise<PublicFeedRow[]> {
    const { categorySlug, minPrice, maxPrice, isInStockOnly, contributorId, brandId, sort } =
      filters;
    return prisma.$queryRaw<PublicFeedRow[]>(Prisma.sql`
      SELECT o.id, o.made_public_at AS "madePublicAt", o.like_count AS "likeCount", s.total
      FROM outfits o
      JOIN outfit_snapshots s ON s.outfit_id = o.id AND s.version = o.published_version
      WHERE o.visibility::text = ${OutfitVisibility.PUBLIC}
        AND o.status::text <> ${OutfitStatus.ARCHIVED}
        AND o.removed_at IS NULL
        AND o.made_public_at IS NOT NULL
        AND NOT EXISTS (
          SELECT 1 FROM outfit_members owner_member
          JOIN users owner_user ON owner_user.id = owner_member.user_id
          WHERE owner_member.outfit_id = o.id
            AND owner_member.role::text = ${OutfitMemberRole.OWNER}
            AND NOT (${visiblePersonSql("owner_user")})
        )
        ${optionalCondition(
          contributorId !== undefined,
          Prisma.sql`EXISTS (
            SELECT 1 FROM users contributor
            WHERE contributor.id = ${contributorId}::uuid AND ${visiblePersonSql("contributor")}
          )`,
        )}
        ${optionalCondition(minPrice !== undefined, Prisma.sql`s.total >= ${minPrice}`)}
        ${optionalCondition(maxPrice !== undefined, Prisma.sql`s.total <= ${maxPrice}`)}
        ${optionalCondition(
          contributorId !== undefined,
          Prisma.sql`${contributorId}::uuid = ANY(s.contributor_ids)`,
        )}
        ${optionalCondition(
          categorySlug !== undefined,
          Prisma.sql`EXISTS (
            SELECT 1
            FROM jsonb_to_recordset(s.items) AS item("productId" uuid)
            JOIN "_CategoryToProduct" product_category ON product_category."B" = item."productId"
            JOIN categories category ON category.id = product_category."A"
            WHERE category.slug = ${categorySlug}
          )`,
        )}
        ${optionalCondition(
          brandId !== undefined,
          Prisma.sql`EXISTS (
            SELECT 1
            FROM jsonb_to_recordset(s.items) AS item("productId" uuid)
            JOIN products product ON product.id = item."productId"
            WHERE product.brand_id = ${brandId}::uuid
          )`,
        )}
        ${optionalCondition(
          isInStockOnly,
          Prisma.sql`NOT EXISTS (
            SELECT 1
            FROM jsonb_to_recordset(s.items) AS item("productId" uuid)
            WHERE NOT EXISTS (
              SELECT 1 FROM product_sizes size
              WHERE size.product_id = item."productId" AND size.stock > ${NO_STOCK}
            )
          )`,
        )}
        ${cursor ? Prisma.sql`AND ${FEED_AFTER_CURSOR[sort](cursor)}` : Prisma.empty}
      ORDER BY ${FEED_ORDER[sort]}
      LIMIT ${take}
    `);
  },

  async loadPublicBuilds(outfitIds: string[]) {
    return prisma.outfit.findMany({
      where: { id: { in: outfitIds } },
      select: {
        id: true,
        title: true,
        visibility: true,
        publishedVersion: true,
        madePublicAt: true,
        removedAt: true,
        likeCount: true,
        saveCount: true,
        commentCount: true,
        snapshots: {
          select: {
            version: true,
            items: true,
            total: true,
            contributorIds: true,
            createdAt: true,
          },
        },
      },
    });
  },

  async listProductStock(productIds: string[]): Promise<Set<string>> {
    const inStockProducts = await prisma.product.findMany({
      where: { id: { in: productIds }, sizes: { some: { stock: { gt: NO_STOCK } } } },
      select: { id: true },
    });
    return new Set(inStockProducts.map(({ id }) => id));
  },

  async listViewerReactions(viewerId: string, outfitIds: string[]) {
    const [likes, saves] = await Promise.all([
      prisma.outfitLike.findMany({
        where: { userId: viewerId, outfitId: { in: outfitIds } },
        select: { outfitId: true },
      }),
      prisma.outfitSave.findMany({
        where: { userId: viewerId, outfitId: { in: outfitIds } },
        select: { outfitId: true },
      }),
    ]);
    return {
      likedOutfitIds: new Set(likes.map(({ outfitId }) => outfitId)),
      savedOutfitIds: new Set(saves.map(({ outfitId }) => outfitId)),
    };
  },

  async findSocialTarget(outfitId: string) {
    return prisma.outfit.findUnique({
      where: { id: outfitId },
      select: {
        id: true,
        title: true,
        status: true,
        visibility: true,
        removedAt: true,
        publishedVersion: true,
        members: { where: HIDDEN_OWNER_MEMBER_WHERE, select: { userId: true } },
      },
    });
  },

  async isShareRecipient(outfitId: string, userId: string): Promise<boolean> {
    const share = await prisma.outfitShare.findUnique({
      where: { outfitId_userId: { outfitId, userId } },
      select: { outfitId: true },
    });
    return share !== null;
  },

  async like(outfitId: string, userId: string): Promise<number> {
    return prisma.$transaction(async (tx) => {
      const { count: insertedCount } = await tx.outfitLike.createMany({
        data: [{ outfitId, userId }],
        skipDuplicates: true,
      });
      const outfit =
        insertedCount === NO_ROWS
          ? await tx.outfit.findUniqueOrThrow({
              where: { id: outfitId },
              select: { likeCount: true },
            })
          : await tx.outfit.update({
              where: { id: outfitId },
              data: { likeCount: { increment: ONE } },
              select: { likeCount: true },
            });
      return outfit.likeCount;
    });
  },

  async unlike(outfitId: string, userId: string): Promise<number> {
    return prisma.$transaction(async (tx) => {
      const { count: deletedCount } = await tx.outfitLike.deleteMany({
        where: { outfitId, userId },
      });
      const outfit =
        deletedCount === NO_ROWS
          ? await tx.outfit.findUniqueOrThrow({
              where: { id: outfitId },
              select: { likeCount: true },
            })
          : await tx.outfit.update({
              where: { id: outfitId },
              data: { likeCount: { decrement: ONE } },
              select: { likeCount: true },
            });
      return outfit.likeCount;
    });
  },

  async save(outfitId: string, userId: string): Promise<number> {
    return prisma.$transaction(async (tx) => {
      const { count: insertedCount } = await tx.outfitSave.createMany({
        data: [{ outfitId, userId }],
        skipDuplicates: true,
      });
      const outfit =
        insertedCount === NO_ROWS
          ? await tx.outfit.findUniqueOrThrow({
              where: { id: outfitId },
              select: { saveCount: true },
            })
          : await tx.outfit.update({
              where: { id: outfitId },
              data: { saveCount: { increment: ONE } },
              select: { saveCount: true },
            });
      return outfit.saveCount;
    });
  },

  async unsave(outfitId: string, userId: string): Promise<number> {
    return prisma.$transaction(async (tx) => {
      const { count: deletedCount } = await tx.outfitSave.deleteMany({
        where: { outfitId, userId },
      });
      const outfit =
        deletedCount === NO_ROWS
          ? await tx.outfit.findUniqueOrThrow({
              where: { id: outfitId },
              select: { saveCount: true },
            })
          : await tx.outfit.update({
              where: { id: outfitId },
              data: { saveCount: { decrement: ONE } },
              select: { saveCount: true },
            });
      return outfit.saveCount;
    });
  },

  async listSavedBuildIds(userId: string, cursor: string | undefined, take: number) {
    return prisma.outfitSave.findMany({
      where: {
        userId,
        outfit: {
          visibility: OutfitVisibility.PUBLIC,
          status: { not: OutfitStatus.ARCHIVED },
          removedAt: null,
          members: { none: HIDDEN_OWNER_MEMBER_WHERE },
        },
      },
      orderBy: [{ createdAt: "desc" }, { outfitId: "desc" }],
      take,
      ...(cursor ? { cursor: { outfitId_userId: { outfitId: cursor, userId } }, skip: ONE } : {}),
      select: { outfitId: true },
    });
  },

  async listTopLevelComments(outfitId: string, cursor: string | undefined, take: number) {
    return prisma.outfitComment.findMany({
      where: {
        outfitId,
        parentCommentId: null,
        deletedAt: null,
        OR: [{ user: VISIBLE_PERSON_WHERE }, { replies: { some: VISIBLE_COMMENT_WHERE } }],
      },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take,
      ...(cursor ? { cursor: { id: cursor }, skip: ONE } : {}),
      include: commentInclude,
    });
  },

  async listReplies(parentCommentId: string, cursor: string | undefined, take: number) {
    return prisma.outfitComment.findMany({
      where: { parentCommentId, ...VISIBLE_COMMENT_WHERE },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      take,
      ...(cursor ? { cursor: { id: cursor }, skip: ONE } : {}),
      include: commentInclude,
    });
  },

  async findComment(commentId: string, client: DbClient = prisma) {
    return client.outfitComment.findFirst({
      where: { id: commentId, deletedAt: null },
      select: { id: true, outfitId: true, userId: true, parentCommentId: true },
    });
  },

  async createComment(input: {
    outfitId: string;
    userId: string;
    body: string;
    parentCommentId: string | null;
  }): Promise<OutfitCommentRow> {
    return prisma.$transaction(async (tx) => {
      const comment = await tx.outfitComment.create({ data: input, include: commentInclude });
      await tx.outfit.update({
        where: { id: input.outfitId },
        data: { commentCount: { increment: ONE } },
      });
      if (input.parentCommentId) {
        await tx.outfitComment.update({
          where: { id: input.parentCommentId },
          data: { replyCount: { increment: ONE } },
        });
      }
      return comment;
    });
  },

  async softDeleteCommentInTransaction(
    tx: Prisma.TransactionClient,
    commentId: string,
    deletedAt: Date,
  ): Promise<boolean> {
    const { count: deletedCount } = await tx.outfitComment.updateMany({
      where: { id: commentId, deletedAt: null },
      data: { deletedAt },
    });
    if (deletedCount === NO_ROWS) return COMMENT_NOT_DELETED;

    const comment = await tx.outfitComment.findUniqueOrThrow({
      where: { id: commentId },
      select: { outfitId: true, parentCommentId: true },
    });
    const { count: hiddenReplyCount } = await tx.outfitComment.updateMany({
      where: { parentCommentId: commentId, deletedAt: null },
      data: { deletedAt },
    });
    await tx.outfit.update({
      where: { id: comment.outfitId },
      data: { commentCount: { decrement: ONE + hiddenReplyCount } },
    });
    if (comment.parentCommentId) {
      await tx.outfitComment.update({
        where: { id: comment.parentCommentId },
        data: { replyCount: { decrement: ONE } },
      });
    }
    return COMMENT_DELETED;
  },

  async softDeleteComment(commentId: string, deletedAt: Date): Promise<boolean> {
    return prisma.$transaction((tx) =>
      outfitSocialRepository.softDeleteCommentInTransaction(tx, commentId, deletedAt),
    );
  },

  async markRemoved(
    outfitId: string,
    removedAt: Date,
    client: DbClient = prisma,
  ): Promise<boolean> {
    const { count: removedCount } = await client.outfit.updateMany({
      where: { id: outfitId, removedAt: null },
      data: { removedAt },
    });
    return removedCount > NO_ROWS;
  },
};

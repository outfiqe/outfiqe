import { HTTP_STATUS } from "#constants/http.constants.js";
import { prisma } from "#db/prisma.js";
import type { Prisma } from "#generated/prisma/client.js";
import {
  type ContentReportReason,
  ContentReportStatus,
  ContentReportTarget,
  ModerationDecidedBy,
  OutfitMemberRole,
  OutfitPhotoStatus,
  OutfitVisibility,
  ProductStatus,
} from "#generated/prisma/enums.js";
import {
  buildCursorPage,
  decodeCursor,
  encodeCursor,
  NEXT_PAGE_PROBE_ROWS,
} from "#lib/pagination.utils.js";
import { AppError } from "#middlewares/error-handler.js";
import { creatorLookRepository } from "#modules/creator-looks/creator-look.repository.js";
import { moderationRecordRepository } from "#modules/moderation-records/moderation-record.repository.js";
import type { DbClient } from "#types/db.types.js";

import { REPORTS_BEFORE_REVIEW_HOLD } from "./content-report.constants.js";
import type {
  ContentReportListItem,
  ContentReportPage,
  ContentReportTargetPreview,
  ReportableTarget,
  ResolvableContentReport,
  ResolveReportInput,
} from "./content-report.types.js";

const NO_ROWS_UPDATED = 0;
const NO_REPORTERS = 0;

type ReportCursor = { c: string; i: string };

type CreateContentReportData = {
  targetType: ContentReportTarget;
  targetId: string;
  reason: ContentReportReason;
  note: string | null;
  reportedById: string | null;
  reporterIpHash: string | null;
};

const lookTargetSelect = {
  id: true,
  imageUrl: true,
  caption: true,
  discoveryStatus: true,
  deletedAt: true,
  creator: { select: { id: true, name: true, handle: true, contentFlagCount: true } },
} as const;

const commentTargetSelect = {
  id: true,
  creatorLookId: true,
  body: true,
  deletedAt: true,
  user: { select: { id: true, name: true, handle: true, contentFlagCount: true } },
} as const;

const hydrateLookTargets = async (
  lookIds: string[],
): Promise<Map<string, ContentReportTargetPreview>> => {
  if (lookIds.length === 0) return new Map();

  const rows = await prisma.creatorLook.findMany({
    where: { id: { in: lookIds } },
    select: lookTargetSelect,
  });

  return new Map(
    rows.map((row) => [
      row.id,
      {
        lookId: row.id,
        outfitId: null,
        productId: null,
        imageUrl: row.imageUrl,
        discoveryStatus: row.discoveryStatus,
        snippet: row.caption ?? "",
        isRemoved: row.deletedAt !== null,
        author: row.creator,
      },
    ]),
  );
};

const hydrateCommentTargets = async (
  commentIds: string[],
): Promise<Map<string, ContentReportTargetPreview>> => {
  if (commentIds.length === 0) return new Map();

  const rows = await prisma.creatorLookComment.findMany({
    where: { id: { in: commentIds } },
    select: commentTargetSelect,
  });

  return new Map(
    rows.map((row) => [
      row.id,
      {
        lookId: row.creatorLookId,
        outfitId: null,
        productId: null,
        imageUrl: null,
        discoveryStatus: null,
        snippet: row.body,
        isRemoved: row.deletedAt !== null,
        author: row.user,
      },
    ]),
  );
};

const findBuildOwnerId = async (outfitId: string): Promise<string | null> => {
  const owner = await prisma.outfitMember.findFirst({
    where: { outfitId, role: OutfitMemberRole.OWNER },
    select: { userId: true },
  });
  return owner?.userId ?? null;
};

const hydrateBuildTargets = async (
  outfitIds: string[],
): Promise<Map<string, ContentReportTargetPreview>> => {
  if (outfitIds.length === 0) return new Map();

  const rows = await prisma.outfit.findMany({
    where: { id: { in: outfitIds } },
    select: {
      id: true,
      title: true,
      removedAt: true,
      items: {
        take: 1,
        orderBy: { addedAt: "asc" },
        select: { product: { select: { imageUrl: true } } },
      },
      members: {
        where: { role: OutfitMemberRole.OWNER },
        select: {
          user: { select: { id: true, name: true, handle: true, contentFlagCount: true } },
        },
      },
    },
  });

  return new Map(
    rows.flatMap((row) => {
      const [owner] = row.members;
      if (!owner) return [];
      const [firstItem] = row.items;
      return [
        [
          row.id,
          {
            lookId: null,
            outfitId: row.id,
            productId: null,
            imageUrl: firstItem?.product.imageUrl ?? null,
            discoveryStatus: null,
            snippet: row.title ?? "",
            isRemoved: row.removedAt !== null,
            author: owner.user,
          },
        ],
      ];
    }),
  );
};

const hydrateBuildCommentTargets = async (
  commentIds: string[],
): Promise<Map<string, ContentReportTargetPreview>> => {
  if (commentIds.length === 0) return new Map();

  const rows = await prisma.outfitComment.findMany({
    where: { id: { in: commentIds } },
    select: {
      id: true,
      outfitId: true,
      body: true,
      deletedAt: true,
      user: { select: { id: true, name: true, handle: true, contentFlagCount: true } },
    },
  });

  return new Map(
    rows.map((row) => [
      row.id,
      {
        lookId: null,
        outfitId: row.outfitId,
        productId: null,
        imageUrl: null,
        discoveryStatus: null,
        snippet: row.body,
        isRemoved: row.deletedAt !== null,
        author: row.user,
      },
    ]),
  );
};

const hydratePhotoTargets = async (
  photoIds: string[],
): Promise<Map<string, ContentReportTargetPreview>> => {
  if (photoIds.length === 0) return new Map();

  const rows = await prisma.outfitPhoto.findMany({
    where: { id: { in: photoIds } },
    select: {
      id: true,
      outfitId: true,
      imageUrl: true,
      status: true,
      uploader: { select: { id: true, name: true, handle: true, contentFlagCount: true } },
    },
  });

  return new Map(
    rows.flatMap((row) =>
      row.uploader
        ? [
            [
              row.id,
              {
                lookId: null,
                outfitId: row.outfitId,
                productId: null,
                imageUrl: row.imageUrl,
                discoveryStatus: null,
                snippet: "",
                isRemoved: row.status === OutfitPhotoStatus.REMOVED,
                author: row.uploader,
              },
            ],
          ]
        : [],
    ),
  );
};

const hydrateProductTargets = async (
  productIds: string[],
): Promise<Map<string, ContentReportTargetPreview>> => {
  if (productIds.length === 0) return new Map();

  const rows = await prisma.product.findMany({
    where: { id: { in: productIds } },
    select: {
      id: true,
      name: true,
      imageUrl: true,
      status: true,
      deletedAt: true,
      brand: { select: { id: true, name: true } },
    },
  });

  return new Map(
    rows.map((row) => [
      row.id,
      {
        lookId: null,
        outfitId: null,
        productId: row.id,
        imageUrl: row.imageUrl,
        discoveryStatus: null,
        snippet: row.name,
        isRemoved: row.deletedAt !== null || row.status !== ProductStatus.APPROVED,
        author: { id: row.brand.id, name: row.brand.name, handle: null, contentFlagCount: 0 },
      },
    ]),
  );
};

const idsOfType = (
  rows: { targetType: ContentReportTarget; targetId: string }[],
  targetType: ContentReportTarget,
): string[] => rows.filter((row) => row.targetType === targetType).map((row) => row.targetId);

const listInclude = { reportedBy: { select: { name: true } } } as const;

type ContentReportListRow = Prisma.ContentReportGetPayload<{ include: typeof listInclude }>;

const buildReportCursorWhere = (cursor?: string): Prisma.ContentReportWhereInput => {
  const decodedCursor = decodeCursor<ReportCursor>(cursor);
  if (!decodedCursor) return {};

  const { c: cursorCreatedAt, i: cursorReportId } = decodedCursor;
  return {
    OR: [
      { createdAt: { lt: new Date(cursorCreatedAt) } },
      { AND: [{ createdAt: new Date(cursorCreatedAt) }, { id: { lt: cursorReportId } }] },
    ],
  };
};

const hydrateTargetsByType = async (
  rows: ContentReportListRow[],
): Promise<Record<ContentReportTarget, Map<string, ContentReportTargetPreview>>> => {
  const [
    lookTargets,
    commentTargets,
    buildTargets,
    buildCommentTargets,
    photoTargets,
    productTargets,
  ] = await Promise.all([
    hydrateLookTargets(idsOfType(rows, ContentReportTarget.CREATOR_LOOK)),
    hydrateCommentTargets(idsOfType(rows, ContentReportTarget.CREATOR_LOOK_COMMENT)),
    hydrateBuildTargets(idsOfType(rows, ContentReportTarget.OUTFIT_BUILD)),
    hydrateBuildCommentTargets(idsOfType(rows, ContentReportTarget.OUTFIT_BUILD_COMMENT)),
    hydratePhotoTargets(idsOfType(rows, ContentReportTarget.OUTFIT_PHOTO)),
    hydrateProductTargets(idsOfType(rows, ContentReportTarget.PRODUCT)),
  ]);
  return {
    [ContentReportTarget.CREATOR_LOOK]: lookTargets,
    [ContentReportTarget.CREATOR_LOOK_COMMENT]: commentTargets,
    [ContentReportTarget.OUTFIT_BUILD]: buildTargets,
    [ContentReportTarget.OUTFIT_BUILD_COMMENT]: buildCommentTargets,
    [ContentReportTarget.OUTFIT_PHOTO]: photoTargets,
    [ContentReportTarget.PRODUCT]: productTargets,
  };
};

const toContentReportListItem = (
  row: ContentReportListRow,
  target: ContentReportTargetPreview | null,
): ContentReportListItem => ({
  id: row.id,
  targetType: row.targetType,
  targetId: row.targetId,
  reason: row.reason,
  note: row.note,
  source: row.source,
  status: row.status,
  createdAt: row.createdAt,
  resolvedAt: row.resolvedAt,
  resolutionNote: row.resolutionNote,
  reporterName: row.reportedBy?.name ?? null,
  target,
});

export const contentReportRepository = {
  async findReportableTarget(
    targetType: ContentReportTarget,
    targetId: string,
  ): Promise<ReportableTarget | null> {
    switch (targetType) {
      case ContentReportTarget.CREATOR_LOOK: {
        const look = await prisma.creatorLook.findFirst({
          where: { id: targetId, deletedAt: null },
          select: { creatorId: true },
        });
        return look ? { authorId: look.creatorId } : null;
      }
      case ContentReportTarget.CREATOR_LOOK_COMMENT: {
        const comment = await prisma.creatorLookComment.findFirst({
          where: { id: targetId, deletedAt: null },
          select: { userId: true },
        });
        return comment ? { authorId: comment.userId } : null;
      }
      case ContentReportTarget.OUTFIT_BUILD: {
        const build = await prisma.outfit.findFirst({
          where: {
            id: targetId,
            removedAt: null,
            visibility: { in: [OutfitVisibility.PUBLIC, OutfitVisibility.SHARED] },
          },
          select: { id: true },
        });
        const ownerId = build ? await findBuildOwnerId(build.id) : null;
        return ownerId ? { authorId: ownerId } : null;
      }
      case ContentReportTarget.OUTFIT_BUILD_COMMENT: {
        const comment = await prisma.outfitComment.findFirst({
          where: { id: targetId, deletedAt: null },
          select: { userId: true },
        });
        return comment ? { authorId: comment.userId } : null;
      }
      case ContentReportTarget.OUTFIT_PHOTO: {
        const photo = await prisma.outfitPhoto.findFirst({
          where: {
            id: targetId,
            status: { not: OutfitPhotoStatus.REMOVED },
            outfit: {
              removedAt: null,
              visibility: { in: [OutfitVisibility.PUBLIC, OutfitVisibility.SHARED] },
            },
          },
          select: { uploaderId: true },
        });
        return photo?.uploaderId ? { authorId: photo.uploaderId } : null;
      }
      case ContentReportTarget.PRODUCT: {
        const product = await prisma.product.findFirst({
          where: { id: targetId, deletedAt: null, status: ProductStatus.APPROVED },
          select: { id: true },
        });
        return product ? { authorId: null } : null;
      }
    }
  },

  async countDistinctOpenReporters(
    targetType: ContentReportTarget,
    targetId: string,
    client: DbClient = prisma,
  ): Promise<number> {
    const [countRow] = await client.$queryRaw<{ reporterCount: number }[]>`
      SELECT COUNT(DISTINCT COALESCE(reported_by_id::text, reporter_ip_hash))::int AS "reporterCount"
      FROM content_reports
      WHERE target_type = ${targetType}::"ContentReportTarget"
        AND target_id = ${targetId}::uuid
        AND status = ${ContentReportStatus.OPEN}::"ContentReportStatus"
    `;
    return countRow?.reporterCount ?? NO_REPORTERS;
  },

  async create(data: CreateContentReportData): Promise<{ id: string }> {
    if (data.targetType !== ContentReportTarget.CREATOR_LOOK) {
      return prisma.contentReport.create({ data, select: { id: true } });
    }

    return prisma.$transaction(async (tx) => {
      await creatorLookRepository.lockForDiscoveryChange(data.targetId, tx);
      const report = await tx.contentReport.create({ data, select: { id: true } });
      const reporterCount = await contentReportRepository.countDistinctOpenReporters(
        data.targetType,
        data.targetId,
        tx,
      );
      if (reporterCount >= REPORTS_BEFORE_REVIEW_HOLD) {
        await creatorLookRepository.holdForReview(data.targetId, new Date(), tx);
      }
      return report;
    });
  },

  incrementUserFlagCount(userId: string, client: DbClient = prisma): Promise<unknown> {
    return client.user.update({
      where: { id: userId },
      data: { contentFlagCount: { increment: 1 } },
    });
  },

  countOpen(): Promise<number> {
    return prisma.contentReport.count({ where: { status: ContentReportStatus.OPEN } });
  },

  async listForAdmin({
    status,
    cursor,
    limit,
  }: {
    status?: ContentReportStatus;
    cursor?: string;
    limit: number;
  }): Promise<ContentReportPage> {
    const rows = await prisma.contentReport.findMany({
      where: { ...(status ? { status } : {}), ...buildReportCursorWhere(cursor) },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: limit + NEXT_PAGE_PROBE_ROWS,
      include: listInclude,
    });

    const { items: pageRows, nextCursor } = buildCursorPage(rows, limit, (row) =>
      encodeCursor<ReportCursor>({ c: row.createdAt.toISOString(), i: row.id }),
    );

    const targetsByType = await hydrateTargetsByType(pageRows);
    const items = pageRows.map((row) =>
      toContentReportListItem(row, targetsByType[row.targetType].get(row.targetId) ?? null),
    );

    return { items, nextCursor };
  },

  async findResolvableReport(id: string): Promise<ResolvableContentReport | null> {
    return prisma.contentReport.findUnique({
      where: { id },
      select: {
        id: true,
        status: true,
        targetType: true,
        targetId: true,
        reason: true,
        note: true,
        createdAt: true,
      },
    });
  },

  resolveWithModerationRecord<Outcome>(
    {
      reportId,
      status,
      resolutionNote,
      resolvedById,
      resolvedAt,
      moderationRecord,
    }: ResolveReportInput,
    applyDecision: (tx: Prisma.TransactionClient) => Promise<Outcome>,
  ): Promise<Outcome> {
    return prisma.$transaction(async (tx) => {
      const { count: resolvedCount } = await tx.contentReport.updateMany({
        where: { id: reportId, status: ContentReportStatus.OPEN },
        data: { status, resolutionNote, resolvedById, resolvedAt },
      });
      if (resolvedCount === NO_ROWS_UPDATED) {
        throw new AppError(
          "CONTENT_REPORT_ALREADY_RESOLVED",
          "This report has already been resolved.",
          HTTP_STATUS.CONFLICT,
        );
      }

      await moderationRecordRepository.create(tx, {
        ...moderationRecord,
        reportId,
        decidedAt: resolvedAt,
        decidedBy: ModerationDecidedBy.MODERATOR,
        decidedById: resolvedById,
      });

      return applyDecision(tx);
    });
  },
};

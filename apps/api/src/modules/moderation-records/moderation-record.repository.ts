import { prisma } from "#db/prisma.js";
import { Prisma } from "#generated/prisma/client.js";
import { ContentReportTarget, ModerationDecision } from "#generated/prisma/enums.js";
import {
  buildCursorPage,
  decodeCursor,
  encodeCursor,
  NEXT_PAGE_PROBE_ROWS,
} from "#lib/pagination.utils.js";
import type { DbClient } from "#types/db.types.js";

import type {
  CreateModerationRecordData,
  ModerationRecordListFilters,
  ModerationRecordPage,
  ModerationRecordView,
} from "./moderation-record.types.js";

const NO_VIOLATIONS = 0;

type ModerationRecordCursor = { d: string; i: string };

const selectRecordView = Prisma.sql`
  SELECT
    record."id",
    record."report_id" AS "reportId",
    record."target_type" AS "targetType",
    record."target_id" AS "targetId",
    record."report_reason" AS "reportReason",
    record."report_note" AS "reportNote",
    record."reported_at" AS "reportedAt",
    record."decision",
    record."decision_note" AS "decisionNote",
    record."decided_at" AS "decidedAt",
    record."decided_by" AS "decidedBy",
    record."decided_by_id" AS "decidedById",
    decider."name" AS "decidedByName",
    record."target_existed" AS "targetExisted",
    record."is_backfilled" AS "isBackfilled",
    record."purge_after" AS "purgeAfter",
    record."created_at" AS "createdAt"
  FROM "moderation_records" record
  LEFT JOIN "users" decider ON decider."id" = record."decided_by_id"
`;

const buildListConditions = ({
  targetType,
  targetId,
  decision,
  from,
  to,
  cursor,
}: ModerationRecordListFilters): Prisma.Sql[] => {
  const conditions: Prisma.Sql[] = [];
  if (targetType) {
    conditions.push(Prisma.sql`record."target_type" = ${targetType}::"ContentReportTarget"`);
  }
  if (targetId) conditions.push(Prisma.sql`record."target_id" = ${targetId}::uuid`);
  if (decision) conditions.push(Prisma.sql`record."decision" = ${decision}::"ModerationDecision"`);
  if (from) conditions.push(Prisma.sql`record."decided_at" >= ${from}::timestamp`);
  if (to) conditions.push(Prisma.sql`record."decided_at" <= ${to}::timestamp`);

  const decodedCursor = decodeCursor<ModerationRecordCursor>(cursor);
  if (decodedCursor) {
    conditions.push(
      Prisma.sql`(record."decided_at", record."id") < (${decodedCursor.d}::timestamp, ${decodedCursor.i}::uuid)`,
    );
  }
  return conditions;
};

export const moderationRecordRepository = {
  create(tx: Prisma.TransactionClient, data: CreateModerationRecordData): Promise<{ id: string }> {
    return tx.moderationRecord.create({ data, select: { id: true } });
  },

  async countUpheldViolationsByAuthor(
    authorId: string,
    since: Date,
    tx: DbClient,
  ): Promise<number> {
    const [countRow] = await tx.$queryRaw<{ violationCount: number }[]>`
      SELECT (
        SELECT COUNT(*)
        FROM moderation_records record
        JOIN creator_looks look ON look.id = record.target_id
        WHERE record.target_type = ${ContentReportTarget.CREATOR_LOOK}::"ContentReportTarget"
          AND record.decision = ${ModerationDecision.REMOVE_CONTENT}::"ModerationDecision"
          AND record.decided_at >= ${since}
          AND look.creator_id = ${authorId}::uuid
      ) + (
        SELECT COUNT(*)
        FROM moderation_records record
        JOIN creator_look_comments comment ON comment.id = record.target_id
        WHERE record.target_type = ${ContentReportTarget.CREATOR_LOOK_COMMENT}::"ContentReportTarget"
          AND record.decision = ${ModerationDecision.REMOVE_CONTENT}::"ModerationDecision"
          AND record.decided_at >= ${since}
          AND comment.user_id = ${authorId}::uuid
      ) AS "violationCount"
    `;
    return Number(countRow?.violationCount ?? NO_VIOLATIONS);
  },

  async findLatestUpheldViolationAtByAuthor(
    authorId: string,
    since: Date,
    tx: DbClient,
  ): Promise<Date | null> {
    const [latestRow] = await tx.$queryRaw<{ latestViolationAt: Date | null }[]>`
      SELECT GREATEST(
        (
          SELECT MAX(record.decided_at)
          FROM moderation_records record
          JOIN creator_looks look ON look.id = record.target_id
          WHERE record.target_type = ${ContentReportTarget.CREATOR_LOOK}::"ContentReportTarget"
            AND record.decision = ${ModerationDecision.REMOVE_CONTENT}::"ModerationDecision"
            AND record.decided_at >= ${since}
            AND look.creator_id = ${authorId}::uuid
        ),
        (
          SELECT MAX(record.decided_at)
          FROM moderation_records record
          JOIN creator_look_comments comment ON comment.id = record.target_id
          WHERE record.target_type = ${ContentReportTarget.CREATOR_LOOK_COMMENT}::"ContentReportTarget"
            AND record.decision = ${ModerationDecision.REMOVE_CONTENT}::"ModerationDecision"
            AND record.decided_at >= ${since}
            AND comment.user_id = ${authorId}::uuid
        )
      ) AS "latestViolationAt"
    `;
    return latestRow?.latestViolationAt ?? null;
  },

  async extendPostingRestriction(
    authorId: string,
    restrictedUntil: Date,
    tx: DbClient,
  ): Promise<void> {
    await tx.user.updateMany({
      where: {
        id: authorId,
        OR: [{ postingRestrictedUntil: null }, { postingRestrictedUntil: { lt: restrictedUntil } }],
      },
      data: { postingRestrictedUntil: restrictedUntil },
    });
  },

  async list(filters: ModerationRecordListFilters): Promise<ModerationRecordPage> {
    const conditions = buildListConditions(filters);
    const whereClause = conditions.length
      ? Prisma.sql`WHERE ${Prisma.join(conditions, " AND ")}`
      : Prisma.empty;

    const rows = await prisma.$queryRaw<ModerationRecordView[]>(Prisma.sql`
      ${selectRecordView}
      ${whereClause}
      ORDER BY record."decided_at" DESC, record."id" DESC
      LIMIT ${filters.limit + NEXT_PAGE_PROBE_ROWS}
    `);

    return buildCursorPage(rows, filters.limit, (row) =>
      encodeCursor<ModerationRecordCursor>({ d: row.decidedAt.toISOString(), i: row.id }),
    );
  },

  async findById(recordId: string): Promise<ModerationRecordView | null> {
    const [row] = await prisma.$queryRaw<ModerationRecordView[]>(Prisma.sql`
      ${selectRecordView}
      WHERE record."id" = ${recordId}::uuid
    `);
    return row ?? null;
  },
};

import { prisma } from "#db/prisma.js";
import { Prisma } from "#generated/prisma/client.js";
import {
  buildCursorPage,
  decodeCursor,
  encodeCursor,
  NEXT_PAGE_PROBE_ROWS,
} from "#lib/pagination.utils.js";

import type {
  CreateModerationRecordData,
  ModerationRecordListFilters,
  ModerationRecordPage,
  ModerationRecordView,
} from "./moderation-record.types.js";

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

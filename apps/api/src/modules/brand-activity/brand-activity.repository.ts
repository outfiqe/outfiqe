import { DEACTIVATED_PERSON_NAME } from "#constants/person-visibility.constants.js";
import { prisma, prismaRead } from "#db/prisma.js";
import { Prisma } from "#generated/prisma/client.js";
import { BrandActivityOutcome, BrandRole } from "#generated/prisma/enums.js";
import { toShownPerson } from "#lib/person-visibility.utils.js";
import type { DbClient } from "#types/db.types.js";

import {
  BRAND_ACTIVITY_AREAS,
  MAX_BRAND_ACTIVITY_FILTER_OPTIONS,
} from "./brand-activity.constants.js";
import type {
  ActivityChanges,
  BrandActivityFilterOptions,
  BrandActivityListParams,
  BrandActivityRecord,
  RecordBrandActivityInput,
} from "./brand-activity.types.js";

const ACTIVITY_ROW_SELECT = {
  id: true,
  action: true,
  outcome: true,
  attemptedPermission: true,
  actorUserId: true,
  actorBrandRole: true,
  targetType: true,
  targetId: true,
  changes: true,
  createdAt: true,
} as const;

type ActivityRow = Prisma.BrandActivityLogGetPayload<{ select: typeof ACTIVITY_ROW_SELECT }>;

const toActivityWhere = (
  brandId: string,
  { actorUserId, area, from, to }: BrandActivityListParams,
): Prisma.BrandActivityLogWhereInput => ({
  brandId,
  ...(actorUserId ? { actorUserId } : {}),
  ...(area ? { action: { in: [...BRAND_ACTIVITY_AREAS[area]] } } : {}),
  ...(from || to ? { createdAt: { gte: from, lte: to } } : {}),
});

const withActorDetails = async (rows: ActivityRow[]): Promise<BrandActivityRecord[]> => {
  const actorIds = [
    ...new Set(rows.map((row) => row.actorUserId).filter((id): id is string => id !== null)),
  ];
  const actors = actorIds.length
    ? await prismaRead.user.findMany({
        where: { id: { in: actorIds } },
        select: { id: true, name: true, handle: true, avatarUrl: true, accountStatus: true },
      })
    : [];
  const actorById = new Map(actors.map((actor) => [actor.id, actor]));

  return rows.map(({ actorUserId, changes, ...row }) => {
    const actor = actorUserId ? actorById.get(actorUserId) : undefined;
    const shownActor = actor ? toShownPerson(actor) : null;
    return {
      ...row,
      actorUserId,
      actorName: shownActor?.name ?? DEACTIVATED_PERSON_NAME,
      actorAvatarUrl: shownActor?.avatarUrl ?? null,
      changes: changes as ActivityChanges,
    };
  });
};

const resolveActorBrandRole = async (
  client: DbClient,
  userId: string,
  brandId: string,
): Promise<BrandRole> => {
  const brandMembership = await client.brandMembership.findUnique({
    where: { userId_brandId: { userId, brandId } },
    select: { role: true },
  });
  if (brandMembership) return brandMembership.role;

  const workspaceMembership = await client.membership.findFirst({
    where: { userId, organization: { linkedBrandId: brandId } },
    select: { id: true },
  });
  if (workspaceMembership) return BrandRole.STAFF;

  throw new Error(`user ${userId} has no role in brand ${brandId}`);
};

const toActivityData = (input: RecordBrandActivityInput, actorBrandRole: BrandRole) => ({
  brandId: input.brandId,
  actorUserId: input.actor.userId,
  actorBrandRole,
  action: input.action,
  outcome: input.outcome ?? BrandActivityOutcome.SUCCESS,
  attemptedPermission: input.attemptedPermission ?? null,
  targetType: input.target.type,
  targetId: input.target.id,
  changes: input.changes ?? {},
  ipAddress: input.actor.ipAddress,
});

export const brandActivityRepository = {
  async insert(client: DbClient, input: RecordBrandActivityInput): Promise<void> {
    const actorBrandRole = await resolveActorBrandRole(client, input.actor.userId, input.brandId);
    await client.brandActivityLog.create({ data: toActivityData(input, actorBrandRole) });
  },

  async insertMany(
    client: DbClient,
    { brandId, actor }: Pick<RecordBrandActivityInput, "brandId" | "actor">,
    entries: Omit<RecordBrandActivityInput, "brandId" | "actor">[],
  ): Promise<void> {
    if (entries.length === 0) return;
    const actorBrandRole = await resolveActorBrandRole(client, actor.userId, brandId);
    await client.brandActivityLog.createMany({
      data: entries.map((entry) => toActivityData({ ...entry, brandId, actor }, actorBrandRole)),
    });
  },

  async list(brandId: string, params: BrandActivityListParams): Promise<BrandActivityRecord[]> {
    const rows = await prismaRead.brandActivityLog.findMany({
      where: toActivityWhere(brandId, params),
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: params.limit + 1,
      ...(params.cursor ? { cursor: { id: params.cursor }, skip: 1 } : {}),
      select: ACTIVITY_ROW_SELECT,
    });
    return withActorDetails(rows);
  },

  async listFilterOptions(brandId: string): Promise<BrandActivityFilterOptions["actors"]> {
    return prismaRead.$queryRaw<BrandActivityFilterOptions["actors"]>(Prisma.sql`
      SELECT DISTINCT actor.id, actor.name
      FROM brand_activity_logs entry
      JOIN users actor ON actor.id = entry.actor_user_id
      WHERE entry.brand_id = ${brandId}::uuid
      ORDER BY actor.name, actor.id
      LIMIT ${MAX_BRAND_ACTIVITY_FILTER_OPTIONS}
    `);
  },

  async deleteExpiredBatch(retentionDays: number, batchSize: number): Promise<number> {
    return prisma.$executeRaw`
      DELETE FROM brand_activity_logs
      WHERE id IN (
        SELECT id FROM brand_activity_logs
        WHERE created_at < now() - make_interval(days => ${retentionDays}::int)
        ORDER BY created_at
        LIMIT ${batchSize}
      )`;
  },
};

import { ACCOUNT_REOPEN_WINDOW_DAYS } from "@outfiqe/utils";
import { subDays } from "date-fns/subDays";

import { prisma } from "#db/prisma.js";
import { Prisma } from "#generated/prisma/client.js";
import { AccountClosureStatus, AccountStatus } from "#generated/prisma/enums.js";
import type { DbClient } from "#types/db.types.js";

const adminSelect = {
  id: true,
  status: true,
  source: true,
  reason: true,
  confirmationCode: true,
  requestedAt: true,
  resolvedAt: true,
  reopenedAt: true,
  resolutionNote: true,
  forfeitedBalanceAmount: true,
  resolvedBy: { select: { name: true } },
  user: { select: { id: true, name: true, email: true, role: true, accountStatus: true } },
} satisfies Prisma.AccountClosureRequestSelect;

const NO_ROWS = 0;

type PendingRequestOwnerRow = { id: string; user_id: string };

export type AdminClosureRow = Prisma.AccountClosureRequestGetPayload<{
  select: typeof adminSelect;
}>;

export const accountClosureRepository = {
  listDueForReopenReminder(
    { now, windowEnd, take }: { now: Date; windowEnd: Date; take: number },
    client: DbClient = prisma,
  ) {
    return client.accountClosureRequest.findMany({
      where: {
        status: AccountClosureStatus.COMPLETED,
        reopenableUntil: { gt: now, lte: windowEnd },
        reopenReminderSentAt: null,
        erasureClaimedAt: null,
        user: { accountStatus: AccountStatus.CLOSURE_REQUESTED },
      },
      orderBy: { reopenableUntil: "asc" },
      take,
      select: { id: true, reopenableUntil: true, user: { select: { email: true } } },
    });
  },

  async claimReopenReminder(requestId: string, claimedAt: Date): Promise<boolean> {
    const { count } = await prisma.accountClosureRequest.updateMany({
      where: {
        id: requestId,
        status: AccountClosureStatus.COMPLETED,
        reopenReminderSentAt: null,
        erasureClaimedAt: null,
        user: { accountStatus: AccountStatus.CLOSURE_REQUESTED },
      },
      data: { reopenReminderSentAt: claimedAt },
    });
    return count > NO_ROWS;
  },

  async releaseReopenReminder(requestId: string, claimedAt: Date): Promise<void> {
    await prisma.accountClosureRequest.updateMany({
      where: { id: requestId, reopenReminderSentAt: claimedAt },
      data: { reopenReminderSentAt: null },
    });
  },

  findPendingForUser(userId: string) {
    return prisma.accountClosureRequest.findFirst({
      where: { userId, status: AccountClosureStatus.PENDING },
    });
  },

  async findPendingRequestIdsByUserId(
    userIds: string[],
    client: DbClient,
  ): Promise<Map<string, string>> {
    if (userIds.length === NO_ROWS) return new Map();
    const pendingRequests = await client.$queryRaw<PendingRequestOwnerRow[]>(Prisma.sql`
      SELECT id, user_id
      FROM account_closure_requests
      WHERE user_id = ANY(${userIds}::uuid[])
        AND status = ${AccountClosureStatus.PENDING}::"AccountClosureStatus"
      FOR SHARE
    `);
    return new Map(pendingRequests.map(({ id, user_id }) => [user_id, id]));
  },

  findPendingRequestId(where: { id: string } | { userId: string }, client: DbClient) {
    return client.accountClosureRequest.findFirst({
      where: { ...where, status: AccountClosureStatus.PENDING },
      select: { id: true },
    });
  },

  findLatestForUser(userId: string) {
    return prisma.accountClosureRequest.findFirst({
      where: { userId },
      orderBy: [{ requestedAt: "desc" }, { id: "desc" }],
    });
  },

  create(request: Prisma.AccountClosureRequestUncheckedCreateInput, client: DbClient = prisma) {
    return client.accountClosureRequest.create({ data: request });
  },

  findById(requestId: string, client: DbClient = prisma) {
    return client.accountClosureRequest.findUnique({
      where: { id: requestId },
      select: {
        id: true,
        status: true,
        user: { select: { id: true, role: true, email: true, accountStatus: true } },
      },
    });
  },

  async resolvePending(
    where: { id: string } | { userId: string },
    resolution: {
      status: AccountClosureStatus;
      resolvedById: string;
      resolutionNote: string | null;
      resolvedAt?: Date;
      reopenableUntil?: Date | null;
      forfeitedBalanceAmount?: number;
      balanceForfeitedAt?: Date;
    },
    client: DbClient = prisma,
  ): Promise<boolean> {
    const { count } = await client.accountClosureRequest.updateMany({
      where: { ...where, status: AccountClosureStatus.PENDING },
      data: { resolvedAt: new Date(), ...resolution },
    });
    return count > 0;
  },

  async markReopened(
    requestId: string,
    reopenedAt: Date,
    client: DbClient,
  ): Promise<string | null> {
    const [reopened] = await client.accountClosureRequest.updateManyAndReturn({
      where: {
        id: requestId,
        status: AccountClosureStatus.COMPLETED,
        reopenableUntil: { gt: reopenedAt },
        resolvedAt: { gt: subDays(reopenedAt, ACCOUNT_REOPEN_WINDOW_DAYS) },
      },
      data: { status: AccountClosureStatus.REOPENED, reopenedAt },
      select: { userId: true },
    });
    return reopened?.userId ?? null;
  },

  listForAdmin({
    status,
    cursor,
    take,
  }: {
    status?: AccountClosureStatus;
    cursor?: string;
    take: number;
  }): Promise<AdminClosureRow[]> {
    return prisma.accountClosureRequest.findMany({
      where: { status },
      orderBy: [{ requestedAt: "desc" }, { id: "desc" }],
      take,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
      select: adminSelect,
    });
  },
};

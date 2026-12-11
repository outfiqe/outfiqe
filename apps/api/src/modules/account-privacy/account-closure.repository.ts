import { ACCOUNT_REOPEN_WINDOW_DAYS } from "@outfiqe/utils";
import { subDays } from "date-fns/subDays";

import { prisma } from "#db/prisma.js";
import type { Prisma } from "#generated/prisma/client.js";
import { AccountClosureStatus, AccountStatus } from "#generated/prisma/enums.js";
import type { DbClient } from "#types/db.types.js";

import { PAYOUT_ELIGIBLE_ACCOUNT_STATUSES } from "./account-privacy.constants.js";

const SINGLE_CLOSURE = 1;
const LATEST_LINK_ONLY = 1;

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
  payoutBlockedAt: true,
  payoutSettledAt: true,
  payoutDetailLinks: {
    where: { usedAt: null, revokedAt: null },
    orderBy: { createdAt: "desc" },
    take: LATEST_LINK_ONLY,
    select: { expiresAt: true, failedAttempts: true },
  },
  resolvedBy: { select: { name: true } },
  user: { select: { id: true, name: true, email: true, role: true, accountStatus: true } },
} satisfies Prisma.AccountClosureRequestSelect;

const NO_ROWS = 0;

export const awaitingNewPayoutDetailsWhere = {
  status: AccountClosureStatus.COMPLETED,
  payoutBlockedAt: { not: null },
  payoutSettledAt: null,
} satisfies Prisma.AccountClosureRequestWhereInput;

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

  findLatestForUser(userId: string) {
    return prisma.accountClosureRequest.findFirst({
      where: { userId },
      orderBy: [{ requestedAt: "desc" }, { id: "desc" }],
    });
  },

  create(request: Prisma.AccountClosureRequestUncheckedCreateInput, client: DbClient = prisma) {
    return client.accountClosureRequest.create({ data: request });
  },

  findById(requestId: string) {
    return prisma.accountClosureRequest.findUnique({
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
      payoutBankAccountId?: string | null;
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

  listDueForPayout(
    { now, cursor, take }: { now: Date; cursor?: string; take: number },
    client: DbClient = prisma,
  ) {
    return client.accountClosureRequest.findMany({
      where: {
        status: AccountClosureStatus.COMPLETED,
        payoutBankAccountId: { not: null },
        payoutBlockedAt: null,
        payoutSettledAt: null,
        OR: [{ reopenableUntil: null }, { reopenableUntil: { lte: now } }],
        user: { accountStatus: { in: PAYOUT_ELIGIBLE_ACCOUNT_STATUSES } },
      },
      orderBy: { id: "asc" },
      take,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
      select: { id: true, userId: true, payoutBankAccountId: true },
    });
  },

  async markPayoutBlocked(userId: string, client: DbClient = prisma): Promise<void> {
    await client.accountClosureRequest.updateMany({
      where: {
        userId,
        status: AccountClosureStatus.COMPLETED,
        payoutBankAccountId: { not: null },
        payoutBlockedAt: null,
      },
      data: { payoutBlockedAt: new Date() },
    });
  },

  async findAwaitingNewPayoutDetails(
    where: { id: string } | { userId: string },
    client: DbClient = prisma,
  ): Promise<{ id: string; userId: string } | null> {
    const [closure] = await client.accountClosureRequest.findMany({
      where: { ...where, ...awaitingNewPayoutDetailsWhere },
      orderBy: [{ requestedAt: "desc" }, { id: "desc" }],
      take: SINGLE_CLOSURE,
      select: { id: true, userId: true },
    });
    return closure ?? null;
  },

  async replacePayoutAccountWhileBlocked(
    requestId: string,
    bankAccountId: string,
    client: DbClient,
  ): Promise<boolean> {
    const { count } = await client.accountClosureRequest.updateMany({
      where: { id: requestId, ...awaitingNewPayoutDetailsWhere },
      data: { payoutBankAccountId: bankAccountId },
    });
    return count > NO_ROWS;
  },

  async clearPayoutBlockForVerifiedAccount(bankAccountId: string, client: DbClient): Promise<void> {
    await client.accountClosureRequest.updateMany({
      where: { payoutBankAccountId: bankAccountId, ...awaitingNewPayoutDetailsWhere },
      data: { payoutBlockedAt: null },
    });
  },

  async markPayoutSettled(requestId: string, client: DbClient = prisma): Promise<void> {
    await client.accountClosureRequest.update({
      where: { id: requestId },
      data: { payoutSettledAt: new Date() },
    });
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

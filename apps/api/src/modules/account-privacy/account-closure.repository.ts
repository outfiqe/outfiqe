import { prisma } from "#db/prisma.js";
import type { Prisma } from "#generated/prisma/client.js";
import { type AccountClosureSource, AccountClosureStatus } from "#generated/prisma/enums.js";
import type { DbClient } from "#types/db.types.js";

const adminSelect = {
  id: true,
  status: true,
  source: true,
  reason: true,
  confirmationCode: true,
  requestedAt: true,
  resolvedAt: true,
  resolutionNote: true,
  resolvedBy: { select: { name: true } },
  user: { select: { id: true, name: true, email: true, role: true, accountStatus: true } },
} satisfies Prisma.AccountClosureRequestSelect;

export type AdminClosureRow = Prisma.AccountClosureRequestGetPayload<{
  select: typeof adminSelect;
}>;

export const accountClosureRepository = {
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

  create(request: {
    userId: string;
    source: AccountClosureSource;
    reason: string | null;
    confirmationCode: string;
  }) {
    return prisma.accountClosureRequest.create({ data: request });
  },

  findById(requestId: string) {
    return prisma.accountClosureRequest.findUnique({
      where: { id: requestId },
      select: { id: true, status: true, user: { select: { id: true, role: true } } },
    });
  },

  async resolvePending(
    where: { id: string } | { userId: string },
    resolution: {
      status: AccountClosureStatus;
      resolvedById: string;
      resolutionNote: string | null;
    },
    client: DbClient = prisma,
  ): Promise<boolean> {
    const { count } = await client.accountClosureRequest.updateMany({
      where: { ...where, status: AccountClosureStatus.PENDING },
      data: { ...resolution, resolvedAt: new Date() },
    });
    return count > 0;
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

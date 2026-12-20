import { prisma } from "#db/prisma.js";
import type { Prisma } from "#generated/prisma/client.js";
import { CURSOR_ROW_SKIP, NEXT_PAGE_PROBE_ROWS } from "#lib/pagination.utils.js";

import { MUSE_INVITE_SELECT, MUSE_INVITE_STATUS } from "./muse-invite.constants.js";
import type { ListMuseInvitesQuery } from "./muse-invite.schemas.js";
import type {
  CreateMuseInviteInput,
  MuseInviteRecord,
  MuseInviteStatus,
} from "./muse-invite.types.js";

const buildUnresolvedInviteWhere = (): Prisma.MuseApplicationInviteWhereInput => ({
  usedAt: null,
  revokedAt: null,
});

const buildStatusWhere = (
  status: MuseInviteStatus,
  now: Date,
): Prisma.MuseApplicationInviteWhereInput => {
  switch (status) {
    case MUSE_INVITE_STATUS.ACTIVE:
      return { ...buildUnresolvedInviteWhere(), expiresAt: { gt: now } };
    case MUSE_INVITE_STATUS.EXPIRED:
      return { ...buildUnresolvedInviteWhere(), expiresAt: { lte: now } };
    case MUSE_INVITE_STATUS.USED:
      return { usedAt: { not: null } };
    case MUSE_INVITE_STATUS.REVOKED:
      return { usedAt: null, revokedAt: { not: null } };
    default: {
      const unhandledInviteStatus: never = status;
      throw new Error(`Unhandled muse invite status: ${unhandledInviteStatus}`);
    }
  }
};

export const museInviteRepository = {
  async create(input: CreateMuseInviteInput): Promise<MuseInviteRecord> {
    const { userId, invitedById, note, now, expiresAt } = input;
    return prisma.$transaction(async (tx) => {
      await tx.museApplicationInvite.updateMany({
        where: { userId, ...buildUnresolvedInviteWhere(), expiresAt: { lte: now } },
        data: { revokedAt: now },
      });
      return tx.museApplicationInvite.create({
        data: { userId, invitedById, note, expiresAt },
        select: MUSE_INVITE_SELECT,
      });
    });
  },

  async findActiveForUser(userId: string, now: Date): Promise<MuseInviteRecord | null> {
    return prisma.museApplicationInvite.findFirst({
      where: { userId, ...buildStatusWhere(MUSE_INVITE_STATUS.ACTIVE, now) },
      select: MUSE_INVITE_SELECT,
    });
  },

  async findById(inviteId: string): Promise<MuseInviteRecord | null> {
    return prisma.museApplicationInvite.findUnique({
      where: { id: inviteId },
      select: MUSE_INVITE_SELECT,
    });
  },

  async revoke(inviteId: string, now: Date): Promise<boolean> {
    const { count } = await prisma.museApplicationInvite.updateMany({
      where: { id: inviteId, ...buildUnresolvedInviteWhere() },
      data: { revokedAt: now },
    });
    return count > 0;
  },

  async list(query: ListMuseInvitesQuery, now: Date): Promise<MuseInviteRecord[]> {
    const { status, cursor, limit } = query;
    return prisma.museApplicationInvite.findMany({
      where: status ? buildStatusWhere(status, now) : {},
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: limit + NEXT_PAGE_PROBE_ROWS,
      ...(cursor ? { cursor: { id: cursor }, skip: CURSOR_ROW_SKIP } : {}),
      select: MUSE_INVITE_SELECT,
    });
  },

  async consumeActiveInvite(
    tx: Prisma.TransactionClient,
    userId: string,
    usedAt: Date,
  ): Promise<boolean> {
    const { count } = await tx.museApplicationInvite.updateMany({
      where: { userId, ...buildStatusWhere(MUSE_INVITE_STATUS.ACTIVE, usedAt) },
      data: { usedAt },
    });
    return count > 0;
  },
};

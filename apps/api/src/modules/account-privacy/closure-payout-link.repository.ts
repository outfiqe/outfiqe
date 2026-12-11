import { prisma } from "#db/prisma.js";
import type { DbClient } from "#types/db.types.js";

import { awaitingNewPayoutDetailsWhere } from "./account-closure.repository.js";
import { CLOSURE_PAYOUT_LINK_MAX_FAILED_ATTEMPTS } from "./account-privacy.constants.js";

const NO_ROWS = 0;

const usableLinkWhere = (tokenHash: string, now: Date) => ({
  tokenHash,
  usedAt: null,
  revokedAt: null,
  expiresAt: { gt: now },
  failedAttempts: { lt: CLOSURE_PAYOUT_LINK_MAX_FAILED_ATTEMPTS },
  closureRequest: awaitingNewPayoutDetailsWhere,
});

export const closurePayoutLinkRepository = {
  async findUsable(
    tokenHash: string,
    now: Date,
    client: DbClient = prisma,
  ): Promise<{ closureRequestId: string } | null> {
    return client.closurePayoutDetailLink.findFirst({
      where: usableLinkWhere(tokenHash, now),
      select: { closureRequestId: true },
    });
  },

  async markUsed(
    tokenHash: string,
    now: Date,
    client: DbClient,
  ): Promise<{ closureRequestId: string } | null> {
    const [claimedLink] = await client.closurePayoutDetailLink.updateManyAndReturn({
      where: usableLinkWhere(tokenHash, now),
      data: { usedAt: now },
      select: { closureRequestId: true },
    });
    return claimedLink ?? null;
  },

  async recordFailedAttempt(
    tokenHash: string,
  ): Promise<{ closureRequestId: string; failedAttempts: number } | null> {
    const [attemptedLink] = await prisma.closurePayoutDetailLink.updateManyAndReturn({
      where: { tokenHash, usedAt: null, revokedAt: null },
      data: { failedAttempts: { increment: 1 } },
      select: { closureRequestId: true, failedAttempts: true },
    });
    return attemptedLink ?? null;
  },

  async revokeActiveForClosure(
    closureRequestId: string,
    revocation: { revokedAt: Date; revokedById: string | null; reason: string },
    client: DbClient = prisma,
  ): Promise<boolean> {
    const { revokedAt, revokedById, reason } = revocation;
    const { count } = await client.closurePayoutDetailLink.updateMany({
      where: { closureRequestId, usedAt: null, revokedAt: null },
      data: { revokedAt, revokedById, revokeReason: reason },
    });
    return count > NO_ROWS;
  },

  async create(
    link: {
      closureRequestId: string;
      tokenHash: string;
      expiresAt: Date;
      createdById: string | null;
    },
    client: DbClient,
  ): Promise<void> {
    await client.closurePayoutDetailLink.create({ data: link });
  },
};

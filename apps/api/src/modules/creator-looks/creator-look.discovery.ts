import { subDays } from "date-fns/subDays";

import { prisma } from "#db/prisma.js";
import { Prisma } from "#generated/prisma/client.js";
import { AccountStatus, LookDiscoveryStatus } from "#generated/prisma/enums.js";
import logger from "#lib/winston.utils.js";

import { DISCOVERY_PROMOTION_BATCH_SIZE, NEW_ACCOUNT_AGE_DAYS } from "./creator-look.constants.js";

export const DISCOVERABLE_LOOK_WHERE = {
  discoveryStatus: LookDiscoveryStatus.ELIGIBLE,
} satisfies Prisma.CreatorLookWhereInput;

export const FOLLOWER_VISIBLE_LOOK_WHERE = {
  discoveryStatus: { in: [LookDiscoveryStatus.ELIGIBLE, LookDiscoveryStatus.HELD_NEW_ACCOUNT] },
} satisfies Prisma.CreatorLookWhereInput;

export const visibleToViewerLookWhere = (
  viewerId: string | undefined,
): Prisma.CreatorLookWhereInput =>
  viewerId
    ? { OR: [{ creatorId: viewerId }, FOLLOWER_VISIBLE_LOOK_WHERE] }
    : FOLLOWER_VISIBLE_LOOK_WHERE;

export const discoverableLookSql = (lookTableAlias: string): Prisma.Sql =>
  Prisma.sql`${Prisma.raw(`${lookTableAlias}.discovery_status`)} = ${Prisma.raw(`'${LookDiscoveryStatus.ELIGIBLE}'`)}`;

export const promoteHeldNewAccountLooks = async (
  now: Date = new Date(),
): Promise<{ promotedLooks: number }> => {
  const accountCreatedBefore = subDays(now, NEW_ACCOUNT_AGE_DAYS);
  let promotedLooks = 0;
  let promotedInBatch: number;

  do {
    promotedInBatch = await prisma.$executeRaw`
      UPDATE creator_looks
      SET discovery_status = ${LookDiscoveryStatus.ELIGIBLE}::"LookDiscoveryStatus",
          discovery_held_at = NULL
      WHERE id IN (
        SELECT cl.id
        FROM creator_looks cl
        JOIN users u ON u.id = cl.creator_id
        WHERE cl.discovery_status = ${LookDiscoveryStatus.HELD_NEW_ACCOUNT}::"LookDiscoveryStatus"
          AND cl.deleted_at IS NULL
          AND u.account_status = ${AccountStatus.ACTIVE}::"AccountStatus"
          AND u.created_at <= ${accountCreatedBefore}
          AND (u.posting_restricted_until IS NULL OR u.posting_restricted_until <= ${now})
        ORDER BY cl.created_at ASC
        LIMIT ${DISCOVERY_PROMOTION_BATCH_SIZE}
        FOR UPDATE OF cl SKIP LOCKED
      )
    `;
    promotedLooks += promotedInBatch;
  } while (promotedInBatch >= DISCOVERY_PROMOTION_BATCH_SIZE);

  if (promotedLooks > 0) {
    logger.info(`Promoted ${promotedLooks} held looks to discovery`);
  }
  return { promotedLooks };
};

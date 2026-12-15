import { Prisma } from "#generated/prisma/client.js";
import { LegalHoldTarget } from "#generated/prisma/enums.js";
import logger from "#lib/winston.utils.js";
import { lockHoldableRows } from "#modules/legal-holds/legal-holds.locks.js";
import type { DbClient } from "#types/db.types.js";

import { findClosureMoney } from "./account-closure.money.js";

const NOTHING = 0;

const userIdsWarnedAboutMoney = new Set<string>();

export type ErasureHold = { openReportCount: number; activeHoldCount: number };

type ErasureHoldRow = { open_report_count: number; active_hold_count: number };

export const findErasureHold = async (userId: string, client: DbClient): Promise<ErasureHold> => {
  const [row] = await client.$queryRaw<ErasureHoldRow[]>(Prisma.sql`
    SELECT
      (
        SELECT COUNT(*)::int FROM content_reports report
        WHERE report.status = 'OPEN' AND (
          (report.target_type = 'CREATOR_LOOK' AND EXISTS (
            SELECT 1 FROM creator_looks post
            WHERE post.id = report.target_id AND post.creator_id = ${userId}::uuid))
          OR (report.target_type = 'CREATOR_LOOK_COMMENT' AND EXISTS (
            SELECT 1 FROM creator_look_comments comment
            WHERE comment.id = report.target_id AND comment.user_id = ${userId}::uuid))
          OR (report.target_type = 'OUTFIT_BUILD_COMMENT' AND EXISTS (
            SELECT 1 FROM outfit_comments comment
            WHERE comment.id = report.target_id AND comment.user_id = ${userId}::uuid))
          OR (report.target_type = 'OUTFIT_BUILD' AND EXISTS (
            SELECT 1 FROM outfit_members member
            WHERE member.outfit_id = report.target_id AND member.user_id = ${userId}::uuid))
          OR (report.target_type = 'OUTFIT_PHOTO' AND EXISTS (
            SELECT 1 FROM outfit_photos photo
            WHERE photo.id = report.target_id AND photo.uploader_id = ${userId}::uuid))
        )
      ) AS open_report_count,
      (
        SELECT COUNT(*)::int FROM legal_holds hold
        WHERE hold.status = 'ACTIVE' AND (
          (hold.target_type = 'USER' AND hold.target_id = ${userId}::uuid)
          OR (hold.target_type = 'CREATOR_LOOK' AND EXISTS (
            SELECT 1 FROM creator_looks post
            WHERE post.id = hold.target_id AND post.creator_id = ${userId}::uuid))
          OR (hold.target_type = 'OUTFIT_BUILD' AND EXISTS (
            SELECT 1 FROM outfit_members member
            WHERE member.outfit_id = hold.target_id AND member.user_id = ${userId}::uuid))
          OR (hold.target_type = 'OUTFIT_PHOTO' AND EXISTS (
            SELECT 1 FROM outfit_photos photo
            WHERE photo.id = hold.target_id AND photo.uploader_id = ${userId}::uuid))
        )
      ) AS active_hold_count
  `);
  return {
    openReportCount: row?.open_report_count ?? NOTHING,
    activeHoldCount: row?.active_hold_count ?? NOTHING,
  };
};

const hasOutstandingMoney = async (userId: string, client: DbClient): Promise<boolean> => {
  const { unavailableEarningCount, openWithdrawalCount, payableBalance } = await findClosureMoney(
    userId,
    client,
  );
  const hasMoney = unavailableEarningCount + openWithdrawalCount + payableBalance > NOTHING;
  if (!hasMoney) {
    userIdsWarnedAboutMoney.delete(userId);
    return false;
  }
  if (!userIdsWarnedAboutMoney.has(userId)) {
    userIdsWarnedAboutMoney.add(userId);
    logger.warn(
      `Erasure of account ${userId} is waiting: earnings, a balance or a withdrawal are still outstanding`,
    );
  }
  return true;
};

export const isErasureHeld = async (userId: string, client: DbClient): Promise<boolean> => {
  const { openReportCount, activeHoldCount } = await findErasureHold(userId, client);
  if (openReportCount + activeHoldCount > NOTHING) return true;
  return hasOutstandingMoney(userId, client);
};

export const lockAccountThenCheckHold = async (
  userId: string,
  client: DbClient,
): Promise<boolean> => {
  await lockHoldableRows(client, LegalHoldTarget.USER, [userId]);
  return isErasureHeld(userId, client);
};

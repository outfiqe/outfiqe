import { prisma } from "#db/prisma.js";
import {
  AccountStatus,
  ContentReportSource,
  ContentReportStatus,
  ContentReportTarget,
  CreatorStatus,
  LookDiscoveryStatus,
  MuseApplicationStatus,
  UserRole,
} from "#generated/prisma/enums.js";

import { ACTIVE_MUSE_APPLICATION_STATUSES } from "./muse-application.constants.js";
import type { MuseReviewerSignals } from "./muse-eligibility.schemas.js";

type ReviewerSignalCounts = Omit<MuseReviewerSignals, "accountCreatedAt" | "invite">;

const NO_ROWS = 0;

export type MuseNoticeCandidateQuery = {
  afterUserId: string | null;
  now: Date;
  minFollowers: number;
  accountCreatedBefore: Date;
  qualifiedViewsSince: Date;
  limit: number;
};

export type MuseNoticeCandidate = { id: string; email: string };

const NIL_UUID = "00000000-0000-0000-0000-000000000000";

export const museEligibilityRepository = {
  findNoticeCandidates({
    afterUserId,
    now,
    minFollowers,
    accountCreatedBefore,
    qualifiedViewsSince,
    limit,
  }: MuseNoticeCandidateQuery): Promise<MuseNoticeCandidate[]> {
    return prisma.$queryRaw<MuseNoticeCandidate[]>`
      SELECT member.id, member.email
      FROM users member
      WHERE member.id > ${afterUserId ?? NIL_UUID}::uuid
        AND member.role = ${UserRole.CUSTOMER}::"UserRole"
        AND member.account_status = ${AccountStatus.ACTIVE}::"AccountStatus"
        AND member.email_verified
        AND NOT member.is_creator
        AND member.creator_status <> ${CreatorStatus.APPROVED}::"CreatorStatus"
        AND member.muse_eligibility_notified_at IS NULL
        AND member.created_at <= ${accountCreatedBefore}
        AND NOT EXISTS (
          SELECT 1
          FROM muse_applications application
          WHERE application.user_id = member.id
            AND (
              application.status = ANY(${[...ACTIVE_MUSE_APPLICATION_STATUSES]}::"MuseApplicationStatus"[])
              OR (
                application.status = ${MuseApplicationStatus.REJECTED}::"MuseApplicationStatus"
                AND application.reapply_allowed_at > ${now}
              )
            )
        )
        AND (
          member.follower_count >= ${minFollowers}
          OR EXISTS (
            SELECT 1
            FROM creator_looks look
            JOIN creator_look_views look_view ON look_view.creator_look_id = look.id
            WHERE look.creator_id = member.id
              AND look.deleted_at IS NULL
              AND look_view.created_at >= ${qualifiedViewsSince}
          )
        )
      ORDER BY member.id
      LIMIT ${limit}
    `;
  },

  async claimNotice(userId: string, claimedAt: Date): Promise<boolean> {
    const { count } = await prisma.user.updateMany({
      where: { id: userId, museEligibilityNotifiedAt: null },
      data: { museEligibilityNotifiedAt: claimedAt },
    });
    return count > NO_ROWS;
  },

  async releaseNotice(userId: string, claimedAt: Date): Promise<void> {
    await prisma.user.updateMany({
      where: { id: userId, museEligibilityNotifiedAt: claimedAt },
      data: { museEligibilityNotifiedAt: null },
    });
  },

  async countQualifiedViews(userId: string, since: Date): Promise<number> {
    const [countRow] = await prisma.$queryRaw<{ qualifiedViewCount: bigint }[]>`
      SELECT COUNT(DISTINCT (look_view.creator_look_id, look_view.viewer_id)) AS "qualifiedViewCount"
      FROM creator_looks look
      JOIN creator_look_views look_view ON look_view.creator_look_id = look.id
      JOIN users viewer ON viewer.id = look_view.viewer_id
      WHERE look.creator_id = ${userId}::uuid
        AND look.deleted_at IS NULL
        AND look_view.created_at >= ${since}
        AND look_view.viewer_id <> look.creator_id
        AND viewer.account_status = ${AccountStatus.ACTIVE}::"AccountStatus"
    `;
    return Number(countRow?.qualifiedViewCount ?? NO_ROWS);
  },

  async countActiveWeeks(userId: string, since: Date): Promise<number> {
    const [countRow] = await prisma.$queryRaw<{ activeWeekCount: bigint }[]>`
      SELECT COUNT(DISTINCT date_trunc('week', look.created_at)) AS "activeWeekCount"
      FROM creator_looks look
      WHERE look.creator_id = ${userId}::uuid
        AND look.deleted_at IS NULL
        AND look.created_at >= ${since}
    `;
    return Number(countRow?.activeWeekCount ?? NO_ROWS);
  },

  async countReviewerSignals(userId: string): Promise<ReviewerSignalCounts> {
    const [lookCounts] = await prisma.$queryRaw<
      { totalLooks: bigint; looksHeldForReview: bigint; looksSuppressed: bigint }[]
    >`
      SELECT
        COUNT(*) AS "totalLooks",
        COUNT(*) FILTER (
          WHERE look.discovery_status IN (
            ${LookDiscoveryStatus.HELD_NEW_ACCOUNT}::"LookDiscoveryStatus",
            ${LookDiscoveryStatus.HELD_REVIEW}::"LookDiscoveryStatus"
          )
        ) AS "looksHeldForReview",
        COUNT(*) FILTER (
          WHERE look.discovery_status = ${LookDiscoveryStatus.SUPPRESSED}::"LookDiscoveryStatus"
        ) AS "looksSuppressed"
      FROM creator_looks look
      WHERE look.creator_id = ${userId}::uuid AND look.deleted_at IS NULL
    `;
    const [reportCounts] = await prisma.$queryRaw<
      { openReports: bigint; upheldReports: bigint; duplicateImageReports: bigint }[]
    >`
      SELECT
        COUNT(*) FILTER (
          WHERE report.status = ${ContentReportStatus.OPEN}::"ContentReportStatus"
            AND report.source = ${ContentReportSource.USER}::"ContentReportSource"
        ) AS "openReports",
        COUNT(*) FILTER (
          WHERE report.status = ${ContentReportStatus.ACTIONED}::"ContentReportStatus"
        ) AS "upheldReports",
        COUNT(*) FILTER (
          WHERE report.source = ${ContentReportSource.SYSTEM_DUPLICATE_IMAGE}::"ContentReportSource"
        ) AS "duplicateImageReports"
      FROM content_reports report
      WHERE (
          report.target_type = ${ContentReportTarget.CREATOR_LOOK}::"ContentReportTarget"
          AND report.target_id IN (SELECT id FROM creator_looks WHERE creator_id = ${userId}::uuid)
        )
        OR (
          report.target_type = ${ContentReportTarget.CREATOR_LOOK_COMMENT}::"ContentReportTarget"
          AND report.target_id IN (SELECT id FROM creator_look_comments WHERE user_id = ${userId}::uuid)
        )
    `;

    return {
      totalLooks: Number(lookCounts?.totalLooks ?? NO_ROWS),
      looksHeldForReview: Number(lookCounts?.looksHeldForReview ?? NO_ROWS),
      looksSuppressed: Number(lookCounts?.looksSuppressed ?? NO_ROWS),
      openReports: Number(reportCounts?.openReports ?? NO_ROWS),
      upheldReports: Number(reportCounts?.upheldReports ?? NO_ROWS),
      duplicateImageReports: Number(reportCounts?.duplicateImageReports ?? NO_ROWS),
    };
  },
};

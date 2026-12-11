import { env } from "#config/env.config.js";
import { HTTP_STATUS } from "#constants/http.constants.js";
import type { UserRole } from "#generated/prisma/enums.js";
import { ContentReportStatus, ContentReportTarget } from "#generated/prisma/enums.js";
import { assertCanEngage } from "#lib/engagement-guard.utils.js";
import { hashToken } from "#lib/opaque-token.utils.js";
import { isLikelyBotUserAgent } from "#lib/user-agent.utils.js";
import { AppError } from "#middlewares/error-handler.js";
import { creatorLookRepository } from "#modules/creator-looks/creator-look.repository.js";
import { creatorLookService } from "#modules/creator-looks/creator-look.service.js";
import {
  computePurgeAfter,
  toModerationDecision,
} from "#modules/moderation-records/moderation-record.utils.js";
import { outfitPhotoService } from "#modules/outfits/photos/photo.service.js";
import { outfitSocialRepository } from "#modules/outfits/social/social.repository.js";
import { outfitSocialService } from "#modules/outfits/social/social.service.js";
import { CONTENT_MODERATE_PERMISSION_KEY } from "#modules/platform-access/platform-access.constants.js";
import { platformAccessService } from "#modules/platform-access/platform-access.service.js";
import { PLATFORM_AUDIT_ACTION } from "#modules/platform-audit/platform-audit.constants.js";
import { platformAudit } from "#modules/platform-audit/platform-audit.service.js";
import { productRepository } from "#modules/products/product.repository.js";

import { CONTENT_REPORT_AUDIT_TARGET_TYPE } from "./content-report.constants.js";
import { contentReportRepository } from "./content-report.repository.js";
import {
  CONTENT_REPORT_RESOLUTION_ACTION,
  type ListContentReportsQuery,
  type ResolveContentReportBody,
  type SubmitContentReportBody,
} from "./content-report.schemas.js";
import type { ContentReportPage } from "./content-report.types.js";

type SubmitReportContext = {
  reporterUserId: string | undefined;
  reporterIp: string | undefined;
  userAgent: string | undefined;
};

const removeReportedContent = async (
  targetType: ContentReportTarget,
  targetId: string,
  principal: { userId: string; role: UserRole },
): Promise<void> => {
  switch (targetType) {
    case ContentReportTarget.CREATOR_LOOK:
      await creatorLookService.remove(targetId, principal);
      return;
    case ContentReportTarget.CREATOR_LOOK_COMMENT: {
      const comment = await creatorLookRepository.findCommentById(targetId);
      if (!comment) return;
      await creatorLookService.removeComment(comment.creatorLookId, targetId, principal);
      return;
    }
    case ContentReportTarget.OUTFIT_BUILD:
      await outfitSocialService.removeBuild(principal, targetId);
      return;
    case ContentReportTarget.OUTFIT_BUILD_COMMENT: {
      const comment = await outfitSocialRepository.findComment(targetId);
      if (!comment) return;
      await outfitSocialService.removeComment(principal, comment.outfitId, targetId);
      return;
    }
    case ContentReportTarget.OUTFIT_PHOTO:
      await outfitPhotoService.removeReportedPhoto(principal, targetId);
      return;
    case ContentReportTarget.PRODUCT: {
      const { id } = await productRepository.reject(targetId, principal.userId);
      await platformAudit.record({
        actorUserId: principal.userId,
        action: PLATFORM_AUDIT_ACTION.PRODUCT_REJECTED,
        summary: "Took a reported product off the storefront",
        targetType: "product",
        targetId: id,
      });
      return;
    }
  }
};

export const contentReportService = {
  async submitReport(
    { targetType, targetId, reason, note }: SubmitContentReportBody,
    { reporterUserId, reporterIp, userAgent }: SubmitReportContext,
  ): Promise<void> {
    if (isLikelyBotUserAgent(userAgent)) return;

    if (reporterUserId) {
      await assertCanEngage(reporterUserId, {
        code: "ADMIN_CANNOT_REPORT",
        message:
          "Staff accounts can't file public reports — use the moderation tools directly instead.",
      });
    }

    const target = await contentReportRepository.findReportableTarget(targetType, targetId);
    if (!target) {
      throw new AppError(
        "CONTENT_NOT_FOUND",
        "This content no longer exists.",
        HTTP_STATUS.NOT_FOUND,
      );
    }

    await contentReportRepository.create({
      targetType,
      targetId,
      reason,
      note: note ?? null,
      reportedById: reporterUserId ?? null,
      reporterIpHash: reporterIp ? hashToken(reporterIp) : null,
    });
  },

  listReports(query: ListContentReportsQuery): Promise<ContentReportPage> {
    return contentReportRepository.listForAdmin(query);
  },

  async countOpen(): Promise<{ openCount: number }> {
    return { openCount: await contentReportRepository.countOpen() };
  },

  async resolveReport(
    reportId: string,
    principal: { userId: string; role: UserRole },
    { action, note }: ResolveContentReportBody,
  ): Promise<{ contentRemoved: boolean }> {
    const report = await contentReportRepository.findResolvableReport(reportId);
    if (!report) {
      throw new AppError(
        "CONTENT_REPORT_NOT_FOUND",
        "This report no longer exists.",
        HTTP_STATUS.NOT_FOUND,
      );
    }
    if (report.status !== ContentReportStatus.OPEN) {
      throw new AppError(
        "CONTENT_REPORT_ALREADY_RESOLVED",
        "This report has already been resolved.",
        HTTP_STATUS.CONFLICT,
      );
    }

    const { targetType, targetId } = report;
    const isRemovingContent = action === CONTENT_REPORT_RESOLUTION_ACTION.REMOVE_CONTENT;

    if (isRemovingContent) {
      const canModerate = await platformAccessService.principalHasPermission(
        principal,
        CONTENT_MODERATE_PERMISSION_KEY,
      );
      if (!canModerate) {
        throw new AppError(
          "FORBIDDEN",
          "You don't have permission to remove content.",
          HTTP_STATUS.FORBIDDEN,
        );
      }
    }

    const target = await contentReportRepository.findReportableTarget(targetType, targetId);
    const resolvedAt = new Date();
    const decision = toModerationDecision(action);

    await contentReportRepository.resolveWithModerationRecord({
      reportId,
      status: isRemovingContent ? ContentReportStatus.ACTIONED : ContentReportStatus.DISMISSED,
      resolutionNote: note ?? null,
      resolvedById: principal.userId,
      resolvedAt,
      moderationRecord: {
        targetType,
        targetId,
        reportReason: report.reason,
        reportNote: report.note,
        reportedAt: report.createdAt,
        decision,
        decisionNote: note ?? null,
        targetExisted: target !== null,
        purgeAfter: computePurgeAfter(resolvedAt, env.MODERATION_RECORD_RETENTION_DAYS),
      },
    });

    await platformAudit.record({
      actorUserId: principal.userId,
      action: PLATFORM_AUDIT_ACTION.CONTENT_REPORT_RESOLVED,
      summary: `Resolved a content report (${decision})`,
      targetType: CONTENT_REPORT_AUDIT_TARGET_TYPE,
      targetId: reportId,
      metadata: { decision, reportedTargetType: targetType, reportedTargetId: targetId },
    });

    if (!isRemovingContent || !target) return { contentRemoved: false };

    await removeReportedContent(targetType, targetId, principal);
    if (target.authorId) {
      await contentReportRepository.incrementUserFlagCount(target.authorId);
    }
    return { contentRemoved: true };
  },
};

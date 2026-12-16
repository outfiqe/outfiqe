import type { Request, Response } from "express";

import { HTTP_STATUS } from "#constants/http.constants.js";
import { sendSuccess } from "#lib/api-response.utils.js";
import { validated } from "#middlewares/validate.js";
import { getPlatformPrincipal } from "#modules/platform-access/platform-access.middleware.js";
import { PLATFORM_AUDIT_ACTION } from "#modules/platform-audit/platform-audit.constants.js";
import { platformAudit } from "#modules/platform-audit/platform-audit.service.js";

import { LEGAL_HOLD_AUDIT_TARGET_TYPE } from "./legal-holds.constants.js";
import type {
  CreateLegalHoldBody,
  ExtendLegalHoldReviewBody,
  LegalHoldIdParam,
  ListLegalHoldsQuery,
  ReleaseLegalHoldBody,
} from "./legal-holds.schemas.js";
import { legalHoldService } from "./legal-holds.service.js";

export const legalHoldController = {
  async open(req: Request, res: Response) {
    const body = validated.body<CreateLegalHoldBody>(res);
    const { actorUserId } = getPlatformPrincipal(res);
    const hold = await legalHoldService.open(body, actorUserId);
    await platformAudit.record({
      actorUserId,
      action: PLATFORM_AUDIT_ACTION.LEGAL_HOLD_OPENED,
      summary: `Opened a legal hold on ${hold.targetType} ${hold.targetId}`,
      targetType: LEGAL_HOLD_AUDIT_TARGET_TYPE,
      targetId: hold.id,
      ipAddress: req.ip ?? null,
      metadata: {
        targetType: hold.targetType,
        targetId: hold.targetId,
        reason: hold.reason,
        reviewDueAt: hold.reviewDueAt.toISOString(),
      },
    });
    sendSuccess(res, hold, "Legal hold opened.", HTTP_STATUS.CREATED);
  },

  async list(req: Request, res: Response) {
    const query = validated.query<ListLegalHoldsQuery>(res);
    const { actorUserId } = getPlatformPrincipal(res);
    const page = await legalHoldService.list(query);
    await platformAudit.record({
      actorUserId,
      action: PLATFORM_AUDIT_ACTION.LEGAL_HOLD_VIEWED,
      summary: "Viewed the list of legal holds",
      targetType: LEGAL_HOLD_AUDIT_TARGET_TYPE,
      ipAddress: req.ip ?? null,
      metadata: { status: query.status ?? null },
    });
    sendSuccess(res, page, "Legal holds.");
  },

  async get(req: Request, res: Response) {
    const { holdId } = validated.params<LegalHoldIdParam>(res);
    const { actorUserId } = getPlatformPrincipal(res);
    const hold = await legalHoldService.get(holdId);
    await platformAudit.record({
      actorUserId,
      action: PLATFORM_AUDIT_ACTION.LEGAL_HOLD_VIEWED,
      summary: `Viewed legal hold ${holdId}`,
      targetType: LEGAL_HOLD_AUDIT_TARGET_TYPE,
      targetId: holdId,
      ipAddress: req.ip ?? null,
    });
    sendSuccess(res, hold, "Legal hold.");
  },

  async extendReview(req: Request, res: Response) {
    const { holdId } = validated.params<LegalHoldIdParam>(res);
    const body = validated.body<ExtendLegalHoldReviewBody>(res);
    const { actorUserId } = getPlatformPrincipal(res);
    const hold = await legalHoldService.extendReview(holdId, body);
    await platformAudit.record({
      actorUserId,
      action: PLATFORM_AUDIT_ACTION.LEGAL_HOLD_REVIEW_DATE_CHANGED,
      summary: `Changed the review date of legal hold ${holdId}`,
      targetType: LEGAL_HOLD_AUDIT_TARGET_TYPE,
      targetId: holdId,
      ipAddress: req.ip ?? null,
      metadata: { reviewDueAt: hold.reviewDueAt.toISOString(), note: body.note },
    });
    sendSuccess(res, hold, "Review date changed.");
  },

  async release(req: Request, res: Response) {
    const { holdId } = validated.params<LegalHoldIdParam>(res);
    const body = validated.body<ReleaseLegalHoldBody>(res);
    const { actorUserId } = getPlatformPrincipal(res);
    const hold = await legalHoldService.release(holdId, body, actorUserId);
    await platformAudit.record({
      actorUserId,
      action: PLATFORM_AUDIT_ACTION.LEGAL_HOLD_RELEASED,
      summary: `Released legal hold ${holdId}`,
      targetType: LEGAL_HOLD_AUDIT_TARGET_TYPE,
      targetId: holdId,
      ipAddress: req.ip ?? null,
      metadata: { note: body.note },
    });
    sendSuccess(res, hold, "Legal hold released.");
  },
};

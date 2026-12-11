import type { Request, Response } from "express";

import { sendSuccess } from "#lib/api-response.utils.js";
import { validated } from "#middlewares/validate.js";
import { getPlatformPrincipal } from "#modules/platform-access/platform-access.middleware.js";
import { PLATFORM_AUDIT_ACTION } from "#modules/platform-audit/platform-audit.constants.js";
import { platformAudit } from "#modules/platform-audit/platform-audit.service.js";

import { accountClosureService } from "./account-closure.service.js";
import { accountErasureAdminService } from "./account-erasure.admin.service.js";
import {
  CLOSURE_AUDIT_TARGET_TYPE,
  IDENTITY_RECORD_AUDIT_TARGET_TYPE,
} from "./account-privacy.constants.js";
import type {
  CancelClosureRequestBody,
  ClosureRequestIdParam,
  CompleteClosureRequestBody,
  IdentityRecordParam,
  ListClosureRequestsQuery,
  RevokeClosurePayoutLinkBody,
} from "./account-privacy.schemas.js";
import {
  issueAndEmailClosurePayoutDetailLink,
  revokeClosurePayoutDetailLink,
} from "./closure-payout-link.service.js";

export const accountClosureAdminController = {
  async list(_req: Request, res: Response) {
    const query = validated.query<ListClosureRequestsQuery>(res);
    const page = await accountClosureService.listForAdmin(query);
    sendSuccess(res, page, "Account closure requests.");
  },

  async erasureProgress(_req: Request, res: Response) {
    const { requestId } = validated.params<ClosureRequestIdParam>(res);
    const progress = await accountErasureAdminService.getProgress(requestId);
    sendSuccess(res, progress, "Erasure progress.");
  },

  async retryErasure(req: Request, res: Response) {
    const { requestId } = validated.params<ClosureRequestIdParam>(res);
    const { actorUserId } = getPlatformPrincipal(res);
    const retriedStepCount = await accountErasureAdminService.retryStuckSteps(requestId);
    await platformAudit.record({
      actorUserId,
      action: PLATFORM_AUDIT_ACTION.ERASURE_STEPS_RETRIED,
      summary: `Retried ${retriedStepCount} stuck erasure steps`,
      targetType: CLOSURE_AUDIT_TARGET_TYPE,
      targetId: requestId,
      ipAddress: req.ip ?? null,
      metadata: { retriedStepCount },
    });
    sendSuccess(res, { retriedStepCount }, "Stuck erasure steps will be retried.");
  },

  async issuePayoutDetailLink(req: Request, res: Response) {
    const { requestId } = validated.params<ClosureRequestIdParam>(res);
    const { actorUserId } = getPlatformPrincipal(res);
    await issueAndEmailClosurePayoutDetailLink(
      requestId,
      { kind: "STAFF", userId: actorUserId },
      req.ip ?? null,
    );
    sendSuccess(res, null, "The bank details link has been emailed.");
  },

  async revokePayoutDetailLink(req: Request, res: Response) {
    const { requestId } = validated.params<ClosureRequestIdParam>(res);
    const { reason } = validated.body<RevokeClosurePayoutLinkBody>(res);
    const { actorUserId } = getPlatformPrincipal(res);
    await revokeClosurePayoutDetailLink(
      requestId,
      { kind: "STAFF", userId: actorUserId },
      reason,
      req.ip ?? null,
    );
    sendSuccess(res, null, "The bank details link has been revoked.");
  },

  async readIdentityRecord(req: Request, res: Response) {
    const { userId } = validated.params<IdentityRecordParam>(res);
    const { actorUserId } = getPlatformPrincipal(res);
    const record = await accountErasureAdminService.readIdentityRecord(userId);
    await platformAudit.record({
      actorUserId,
      action: PLATFORM_AUDIT_ACTION.IDENTITY_RECORD_VIEWED,
      summary: `Viewed the restricted identity record of user ${userId}`,
      targetType: IDENTITY_RECORD_AUDIT_TARGET_TYPE,
      targetId: userId,
      ipAddress: req.ip ?? null,
    });
    sendSuccess(res, record, "Restricted identity record.");
  },

  async complete(req: Request, res: Response) {
    const { requestId } = validated.params<ClosureRequestIdParam>(res);
    const { note } = validated.body<CompleteClosureRequestBody>(res);
    const { actorUserId } = getPlatformPrincipal(res);
    const userId = await accountClosureService.complete(requestId, actorUserId, note);
    await platformAudit.record({
      actorUserId,
      action: PLATFORM_AUDIT_ACTION.ACCOUNT_CLOSURE_COMPLETED,
      summary: `Closed the account of user ${userId}`,
      targetType: CLOSURE_AUDIT_TARGET_TYPE,
      targetId: requestId,
      ipAddress: req.ip ?? null,
      metadata: { userId, note },
    });
    sendSuccess(res, null, "Account closed.");
  },

  async cancel(req: Request, res: Response) {
    const { requestId } = validated.params<ClosureRequestIdParam>(res);
    const { note } = validated.body<CancelClosureRequestBody>(res);
    const { actorUserId } = getPlatformPrincipal(res);
    const userId = await accountClosureService.cancel(requestId, actorUserId, note);
    await platformAudit.record({
      actorUserId,
      action: PLATFORM_AUDIT_ACTION.ACCOUNT_CLOSURE_CANCELLED,
      summary: `Cancelled the closure request of user ${userId}`,
      targetType: CLOSURE_AUDIT_TARGET_TYPE,
      targetId: requestId,
      ipAddress: req.ip ?? null,
      metadata: { userId, note: note ?? null },
    });
    sendSuccess(res, null, "Closure request cancelled.");
  },
};

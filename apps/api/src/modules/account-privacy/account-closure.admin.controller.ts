import type { Request, Response } from "express";

import { sendSuccess } from "#lib/api-response.utils.js";
import { validated } from "#middlewares/validate.js";
import { getPlatformPrincipal } from "#modules/platform-access/platform-access.middleware.js";
import { PLATFORM_AUDIT_ACTION } from "#modules/platform-audit/platform-audit.constants.js";
import { platformAudit } from "#modules/platform-audit/platform-audit.service.js";

import { accountClosureService } from "./account-closure.service.js";
import { CLOSURE_AUDIT_TARGET_TYPE } from "./account-privacy.constants.js";
import type {
  CancelClosureRequestBody,
  ClosureRequestIdParam,
  CompleteClosureRequestBody,
  ListClosureRequestsQuery,
} from "./account-privacy.schemas.js";

export const accountClosureAdminController = {
  async list(_req: Request, res: Response) {
    const query = validated.query<ListClosureRequestsQuery>(res);
    const page = await accountClosureService.listForAdmin(query);
    sendSuccess(res, page, "Account closure requests.");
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

import type { Request, Response } from "express";

import { HTTP_STATUS } from "#constants/http.constants.js";
import { sendSuccess } from "#lib/api-response.utils.js";
import { requireAuthPrincipal } from "#middlewares/require-auth.js";
import { validated } from "#middlewares/validate.js";
import { getPlatformPrincipal } from "#modules/platform-access/platform-access.middleware.js";
import { PLATFORM_AUDIT_ACTION } from "#modules/platform-audit/platform-audit.constants.js";
import { platformAudit } from "#modules/platform-audit/platform-audit.service.js";

import type {
  BrandApplicationIdParam,
  CreateBrandApplicationBody,
  ListBrandApplicationsQuery,
  RejectBrandApplicationBody,
} from "./brand-application.schemas.js";
import { brandApplicationService } from "./brand-application.service.js";

const BRAND_APPLICATION_AUDIT_TARGET_TYPE = "brand-application";

type ApplicationAudit = { action: string; summary: string; applicationId: string };

const recordApplicationAudit = (
  req: Request,
  res: Response,
  { action, summary, applicationId }: ApplicationAudit,
) =>
  platformAudit.record({
    actorUserId: getPlatformPrincipal(res).actorUserId,
    action,
    summary,
    targetType: BRAND_APPLICATION_AUDIT_TARGET_TYPE,
    targetId: applicationId,
    ipAddress: req.ip ?? null,
  });

export const brandApplicationController = {
  async create(_req: Request, res: Response) {
    const body = validated.body<CreateBrandApplicationBody>(res);
    await brandApplicationService.submit(body);

    sendSuccess(
      res,
      null,
      "Application received. We'll be in touch within a week.",
      HTTP_STATUS.CREATED,
    );
  },

  async list(_req: Request, res: Response) {
    const query = validated.query<ListBrandApplicationsQuery>(res);
    const page = await brandApplicationService.list(query);

    sendSuccess(res, page, "Brand applications.");
  },

  async approve(req: Request, res: Response) {
    const { id } = validated.params<BrandApplicationIdParam>(res);
    const principal = requireAuthPrincipal(res);

    const { brandName, ...inviteDelivery } = await brandApplicationService.approve(
      id,
      principal.userId,
    );
    await recordApplicationAudit(req, res, {
      action: PLATFORM_AUDIT_ACTION.BRAND_APPLICATION_APPROVED,
      summary: `Approved the brand application of ${brandName}`,
      applicationId: id,
    });

    sendSuccess(res, inviteDelivery, "Application approved.");
  },

  async resendInvite(_req: Request, res: Response) {
    const { id } = validated.params<BrandApplicationIdParam>(res);
    const principal = requireAuthPrincipal(res);

    const inviteDelivery = await brandApplicationService.resendInvite(id, principal.userId);

    sendSuccess(res, inviteDelivery, "Invite resent.");
  },

  async reject(req: Request, res: Response) {
    const { id } = validated.params<BrandApplicationIdParam>(res);
    const { reason } = validated.body<RejectBrandApplicationBody>(res);
    const principal = requireAuthPrincipal(res);

    const { brandName } = await brandApplicationService.reject(id, principal.userId, reason);
    await recordApplicationAudit(req, res, {
      action: PLATFORM_AUDIT_ACTION.BRAND_APPLICATION_REJECTED,
      summary: `Rejected the brand application of ${brandName}`,
      applicationId: id,
    });

    sendSuccess(res, null, "Application rejected.");
  },
};

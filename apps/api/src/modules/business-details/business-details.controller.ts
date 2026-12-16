import type { Request, Response } from "express";

import { sendSuccess } from "#lib/api-response.utils.js";
import { validated } from "#middlewares/validate.js";
import { getPlatformPrincipal } from "#modules/platform-access/platform-access.middleware.js";
import { PLATFORM_AUDIT_ACTION } from "#modules/platform-audit/platform-audit.constants.js";
import { platformAudit } from "#modules/platform-audit/platform-audit.service.js";

import {
  BUSINESS_DETAILS_AUDIT_TARGET_TYPE,
  BUSINESS_DETAILS_SETTING_KEY,
} from "./business-details.constants.js";
import type { BusinessDetailsBody } from "./business-details.schemas.js";
import { businessDetailsService } from "./business-details.service.js";

export const businessDetailsController = {
  async read(_req: Request, res: Response) {
    sendSuccess(res, await businessDetailsService.read(), "Business details.");
  },

  async save(req: Request, res: Response) {
    const body = validated.body<BusinessDetailsBody>(res);
    const { actorUserId } = getPlatformPrincipal(res);
    const details = await businessDetailsService.save(body, actorUserId);
    await platformAudit.record({
      actorUserId,
      action: PLATFORM_AUDIT_ACTION.BUSINESS_DETAILS_UPDATED,
      summary: "Updated the platform business details",
      targetType: BUSINESS_DETAILS_AUDIT_TARGET_TYPE,
      targetId: BUSINESS_DETAILS_SETTING_KEY,
      ipAddress: req.ip ?? null,
      metadata: { filledFields: Object.keys(details) },
    });
    sendSuccess(res, details, "Business details saved.");
  },
};

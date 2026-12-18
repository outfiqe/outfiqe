import type { Request, Response } from "express";

import { BrandPermission } from "#constants/enums/brand-permission.enum.js";
import { sendSuccess } from "#lib/api-response.utils.js";
import { hasBrandPermission, requireBrandAccess } from "#lib/brand-guard.utils.js";
import type { OverviewPeriodQuery } from "#lib/overview-period.utils.js";
import { validated } from "#middlewares/validate.js";
import { buildBrandActor } from "#modules/brand-activity/brand-activity.utils.js";

import { brandOverviewService } from "./brand-overview.service.js";

export const brandOverviewController = {
  async getMine(req: Request, res: Response) {
    const actor = buildBrandActor(req, res);
    const brandId = await requireBrandAccess(actor, BrandPermission.OVERVIEW_VIEW);
    const { days } = validated.query<OverviewPeriodQuery>(res);
    const [canSeeEarnings, canSeeOrders] = await Promise.all([
      hasBrandPermission(actor, BrandPermission.EARNINGS_VIEW),
      hasBrandPermission(actor, BrandPermission.ORDERS_VIEW),
    ]);
    const overview = await brandOverviewService.getOverview(brandId, days, {
      canSeeEarnings,
      canSeeOrders,
    });
    sendSuccess(res, overview, "Your brand overview.");
  },
};

import type { Request, Response } from "express";

import { sendSuccess } from "#lib/api-response.utils.js";
import { validated } from "#middlewares/validate.js";
import { buildBrandActor } from "#modules/brand-activity/brand-activity.utils.js";

import type { PickupGroupIdParam } from "./pickup.schemas.js";
import { logisticsPickupService } from "./pickup.service.js";

export const logisticsPickupController = {
  async markReady(req: Request, res: Response) {
    const actor = buildBrandActor(req, res);
    const { fulfilmentGroupId } = validated.params<PickupGroupIdParam>(res);
    const pickup = await logisticsPickupService.markReadyForPickup(actor, fulfilmentGroupId);
    sendSuccess(res, pickup, "Marked ready for pickup.");
  },
};

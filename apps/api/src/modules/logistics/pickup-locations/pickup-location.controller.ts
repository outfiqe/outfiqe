import type { Request, Response } from "express";

import { HTTP_STATUS } from "#constants/http.constants.js";
import { sendSuccess } from "#lib/api-response.utils.js";
import { requireAuthPrincipal } from "#middlewares/require-auth.js";
import { validated } from "#middlewares/validate.js";
import { buildBrandActor } from "#modules/brand-activity/brand-activity.utils.js";

import type { PickupLocationBody, PickupLocationIdParam } from "./pickup-location.schemas.js";
import { logisticsPickupLocationService } from "./pickup-location.service.js";

export const logisticsPickupLocationController = {
  async list(_req: Request, res: Response) {
    const { userId } = requireAuthPrincipal(res);
    const pickupLocations = await logisticsPickupLocationService.listPickupLocations(userId);
    sendSuccess(res, { pickupLocations }, "Pickup locations.");
  },

  async create(req: Request, res: Response) {
    const actor = buildBrandActor(req, res);
    const pickupLocation = await logisticsPickupLocationService.createPickupLocation(
      actor,
      validated.body<PickupLocationBody>(res),
    );
    sendSuccess(res, pickupLocation, "Pickup location added.", HTTP_STATUS.CREATED);
  },

  async update(req: Request, res: Response) {
    const actor = buildBrandActor(req, res);
    const { locationId } = validated.params<PickupLocationIdParam>(res);
    const pickupLocation = await logisticsPickupLocationService.updatePickupLocation(
      actor,
      locationId,
      validated.body<PickupLocationBody>(res),
    );
    sendSuccess(res, pickupLocation, "Pickup location updated.");
  },

  async makeDefault(req: Request, res: Response) {
    const actor = buildBrandActor(req, res);
    const { locationId } = validated.params<PickupLocationIdParam>(res);
    await logisticsPickupLocationService.makeDefaultPickupLocation(actor, locationId);
    sendSuccess(res, null, "Default pickup location updated.");
  },

  async remove(req: Request, res: Response) {
    const actor = buildBrandActor(req, res);
    const { locationId } = validated.params<PickupLocationIdParam>(res);
    await logisticsPickupLocationService.removePickupLocation(actor, locationId);
    sendSuccess(res, null, "Pickup location removed.");
  },
};

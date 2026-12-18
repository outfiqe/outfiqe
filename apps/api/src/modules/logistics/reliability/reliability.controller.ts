import type { Request, Response } from "express";

import { sendSuccess } from "#lib/api-response.utils.js";
import { validated } from "#middlewares/validate.js";
import { buildBrandActor } from "#modules/brand-activity/brand-activity.utils.js";

import type { ListBrandIncidentsQuery } from "./reliability.schemas.js";
import { logisticsReliabilityService } from "./reliability.service.js";

export const logisticsReliabilityController = {
  async getMine(req: Request, res: Response) {
    const actor = buildBrandActor(req, res);
    const reliability = await logisticsReliabilityService.getMyBrandReliability(
      actor,
      validated.query<ListBrandIncidentsQuery>(res),
    );
    sendSuccess(res, reliability, "Your delivery reliability.");
  },

  async listBrandsToWatch(_req: Request, res: Response) {
    const brands = await logisticsReliabilityService.listBrandsToWatch();
    sendSuccess(res, { brands }, "Brands to watch.");
  },
};

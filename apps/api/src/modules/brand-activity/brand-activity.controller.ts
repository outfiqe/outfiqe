import type { Request, Response } from "express";

import { sendSuccess } from "#lib/api-response.utils.js";
import { validated } from "#middlewares/validate.js";

import type { ListBrandActivityQuery } from "./brand-activity.schemas.js";
import { brandActivityService } from "./brand-activity.service.js";
import { buildBrandActor } from "./brand-activity.utils.js";

export const brandActivityController = {
  async list(req: Request, res: Response) {
    const actor = buildBrandActor(req, res);
    const query = validated.query<ListBrandActivityQuery>(res);
    sendSuccess(res, await brandActivityService.list(actor, query), "Your brand's activity.");
  },

  async listFilterOptions(req: Request, res: Response) {
    const actor = buildBrandActor(req, res);
    sendSuccess(
      res,
      await brandActivityService.listFilterOptions(actor),
      "Activity filter choices.",
    );
  },
};

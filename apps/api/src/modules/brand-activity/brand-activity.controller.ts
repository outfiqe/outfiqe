import type { Request, Response } from "express";

import { sendSuccess } from "#lib/api-response.utils.js";
import { requireAuthPrincipal } from "#middlewares/require-auth.js";
import { validated } from "#middlewares/validate.js";

import type { ListBrandActivityQuery } from "./brand-activity.schemas.js";
import { brandActivityService } from "./brand-activity.service.js";

export const brandActivityController = {
  async list(_req: Request, res: Response) {
    const { userId } = requireAuthPrincipal(res);
    const query = validated.query<ListBrandActivityQuery>(res);
    sendSuccess(res, await brandActivityService.list(userId, query), "Your brand's activity.");
  },

  async listFilterOptions(_req: Request, res: Response) {
    const { userId } = requireAuthPrincipal(res);
    sendSuccess(
      res,
      await brandActivityService.listFilterOptions(userId),
      "Activity filter choices.",
    );
  },
};

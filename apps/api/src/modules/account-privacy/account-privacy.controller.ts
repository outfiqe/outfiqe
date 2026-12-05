import type { Request, Response } from "express";

import { HTTP_STATUS } from "#constants/http.constants.js";
import { sendSuccess } from "#lib/api-response.utils.js";
import { requireAuthPrincipal } from "#middlewares/require-auth.js";
import { validated } from "#middlewares/validate.js";

import { accountClosureService } from "./account-closure.service.js";
import type { CreateClosureRequestBody } from "./account-privacy.schemas.js";
import { dataExportService } from "./data-export.service.js";

export const accountPrivacyController = {
  async exportData(_req: Request, res: Response) {
    const { userId } = requireAuthPrincipal(res);
    res.setHeader("Cache-Control", "no-store");
    sendSuccess(res, await dataExportService.build(userId), "Your data.");
  },

  async getClosureRequest(_req: Request, res: Response) {
    const { userId } = requireAuthPrincipal(res);
    sendSuccess(res, await accountClosureService.getOwn(userId), "Account closure request.");
  },

  async requestClosure(_req: Request, res: Response) {
    const { userId } = requireAuthPrincipal(res);
    const { reason } = validated.body<CreateClosureRequestBody>(res);
    const { view, isNew } = await accountClosureService.request(userId, reason);
    sendSuccess(
      res,
      view,
      "Account closure requested.",
      isNew ? HTTP_STATUS.CREATED : HTTP_STATUS.OK,
    );
  },

  async cancelClosureRequest(_req: Request, res: Response) {
    const { userId } = requireAuthPrincipal(res);
    await accountClosureService.cancelOwn(userId);
    sendSuccess(res, null, "Account closure request cancelled.");
  },
};

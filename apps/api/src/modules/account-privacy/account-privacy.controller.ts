import type { Request, Response } from "express";

import { HTTP_STATUS } from "#constants/http.constants.js";
import { AccountClosureStatus } from "#generated/prisma/enums.js";
import { sendSuccess } from "#lib/api-response.utils.js";
import { clearRefreshCookie } from "#lib/cookie.utils.js";
import { requireAuthPrincipal } from "#middlewares/require-auth.js";
import { validated } from "#middlewares/validate.js";

import { accountClosureService } from "./account-closure.service.js";
import type {
  CreateClosureRequestBody,
  ReopenAccountBody,
  SendClosureCodeBody,
} from "./account-privacy.schemas.js";
import { accountReopenService } from "./account-reopen.service.js";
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

  async getClosureOptions(_req: Request, res: Response) {
    const { userId } = requireAuthPrincipal(res);
    sendSuccess(res, await accountClosureService.getOptions(userId), "Account closure options.");
  },

  async sendClosureCode(req: Request, res: Response) {
    const { userId } = requireAuthPrincipal(res);
    const { password } = validated.body<SendClosureCodeBody>(res);
    await accountClosureService.sendClosureCode(userId, { password, remoteIp: req.ip });
    sendSuccess(res, null, "We've emailed you a code.");
  },

  async requestClosure(_req: Request, res: Response) {
    const { userId } = requireAuthPrincipal(res);
    const { reason, code, forfeitSmallBalance } = validated.body<CreateClosureRequestBody>(res);
    const { view, isNew } = await accountClosureService.request(userId, {
      reason,
      code,
      shouldForfeitSmallBalance: forfeitSmallBalance === true,
    });
    const isClosed = view.status === AccountClosureStatus.COMPLETED;
    if (isClosed) clearRefreshCookie(res);
    sendSuccess(
      res,
      view,
      isClosed ? "Account closed." : "Account closure requested.",
      isNew ? HTTP_STATUS.CREATED : HTTP_STATUS.OK,
    );
  },

  async reopenAccount(_req: Request, res: Response) {
    const { token } = validated.body<ReopenAccountBody>(res);
    await accountReopenService.reopen(token);
    sendSuccess(res, null, "Account reopened. You can sign in again.");
  },

  async cancelClosureRequest(_req: Request, res: Response) {
    const { userId } = requireAuthPrincipal(res);
    await accountClosureService.cancelOwn(userId);
    sendSuccess(res, null, "Account closure request cancelled.");
  },
};

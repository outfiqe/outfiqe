import type { Request, Response } from "express";

import { HTTP_STATUS } from "#constants/http.constants.js";
import { sendSuccess } from "#lib/api-response.utils.js";
import { requireAuthPrincipal } from "#middlewares/require-auth.js";
import { validated } from "#middlewares/validate.js";

import type {
  CreateMuseApplicationBody,
  UpdateMuseApplicationBody,
} from "./muse-application.schemas.js";
import { museApplicationService } from "./muse-application.service.js";
import { museEligibilityService } from "./muse-eligibility.service.js";

export const museApplicationController = {
  async submit(_req: Request, res: Response) {
    const { userId } = requireAuthPrincipal(res);
    const body = validated.body<CreateMuseApplicationBody>(res);

    const application = await museApplicationService.submit(userId, body);

    sendSuccess(res, application, "Muse application submitted.", HTTP_STATUS.CREATED);
  },

  async getEligibility(_req: Request, res: Response) {
    const { userId } = requireAuthPrincipal(res);
    const eligibility = await museEligibilityService.getEligibility(userId);

    sendSuccess(res, eligibility, "Your muse eligibility.");
  },

  async getMine(_req: Request, res: Response) {
    const { userId } = requireAuthPrincipal(res);
    const applicationState = await museApplicationService.getMine(userId);

    sendSuccess(res, applicationState, "Your muse application.");
  },

  async updateMine(_req: Request, res: Response) {
    const { userId } = requireAuthPrincipal(res);
    const body = validated.body<UpdateMuseApplicationBody>(res);

    const application = await museApplicationService.updateMine(userId, body);

    sendSuccess(res, application, "Muse application updated and sent back for review.");
  },

  async withdrawMine(_req: Request, res: Response) {
    const { userId } = requireAuthPrincipal(res);
    const application = await museApplicationService.withdrawMine(userId);

    sendSuccess(res, application, "Muse application withdrawn.");
  },
};

import type { Request, Response } from "express";

import { sendSuccess } from "#lib/api-response.utils.js";
import { validated } from "#middlewares/validate.js";

import type { CoverageGapsQuery } from "./coverage.schemas.js";
import { logisticsCoverageService } from "./coverage.service.js";

export const logisticsCoverageController = {
  async listGaps(_req: Request, res: Response) {
    const { countryCode } = validated.query<CoverageGapsQuery>(res);
    sendSuccess(res, await logisticsCoverageService.listGaps(countryCode), "Coverage gaps.");
  },
};

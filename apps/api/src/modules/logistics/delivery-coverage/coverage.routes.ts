import { Router } from "express";

import { validate } from "#middlewares/validate.js";
import { platformGuards } from "#modules/platform-access/platform-access.guards.js";

import { logisticsCoverageController } from "./coverage.controller.js";
import { coverageGapsQuerySchema } from "./coverage.schemas.js";

export const logisticsCoverageRoutes = Router();

logisticsCoverageRoutes.get(
  "/",
  ...platformGuards.logisticsRead,
  validate({ query: coverageGapsQuerySchema }),
  logisticsCoverageController.listGaps,
);

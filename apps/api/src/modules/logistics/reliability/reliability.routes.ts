import { Router } from "express";

import { requireActiveAuth } from "#middlewares/require-active-account.js";
import { validate } from "#middlewares/validate.js";
import { requireBrandWorker } from "#modules/crm-access/crm-access.middleware.js";
import { platformGuards } from "#modules/platform-access/platform-access.guards.js";

import { logisticsReliabilityController } from "./reliability.controller.js";
import { listBrandIncidentsQuerySchema } from "./reliability.schemas.js";

const requireBrandOwner = [...requireActiveAuth, requireBrandWorker];

export const logisticsBrandReliabilityRoutes = Router();

logisticsBrandReliabilityRoutes.get(
  "/",
  ...requireBrandOwner,
  validate({ query: listBrandIncidentsQuerySchema }),
  logisticsReliabilityController.getMine,
);

export const logisticsAdminReliabilityRoutes = Router();

logisticsAdminReliabilityRoutes.get(
  "/",
  ...platformGuards.logisticsRead,
  logisticsReliabilityController.listBrandsToWatch,
);

import { Router } from "express";

import { requireActiveAuth } from "#middlewares/require-active-account.js";
import { validate } from "#middlewares/validate.js";
import { requireBrandWorker } from "#modules/crm-access/crm-access.middleware.js";

import { logisticsBrandWriteRateLimit } from "../logistics.rate-limits.js";
import { logisticsPickupController } from "./pickup.controller.js";
import { pickupGroupIdParamSchema } from "./pickup.schemas.js";

const requireBrandOwner = [...requireActiveAuth, requireBrandWorker];

export const logisticsPickupRoutes = Router();

logisticsPickupRoutes.post(
  "/:fulfilmentGroupId/ready",
  ...requireBrandOwner,
  logisticsBrandWriteRateLimit,
  validate({ params: pickupGroupIdParamSchema }),
  logisticsPickupController.markReady,
);

import { Router } from "express";

import { requireActiveAuth } from "#middlewares/require-active-account.js";
import { validate } from "#middlewares/validate.js";
import { requireBrandWorker } from "#modules/crm-access/crm-access.middleware.js";

import { logisticsBrandWriteRateLimit } from "../logistics.rate-limits.js";
import { logisticsBrandReturnController } from "./brand-return.controller.js";
import { brandReturnIdParamSchema, listBrandReturnsQuerySchema } from "./brand-return.schemas.js";

const requireBrandOwner = [...requireActiveAuth, requireBrandWorker];

export const logisticsBrandReturnRoutes = Router();

logisticsBrandReturnRoutes.get(
  "/",
  ...requireBrandOwner,
  validate({ query: listBrandReturnsQuerySchema }),
  logisticsBrandReturnController.listMine,
);

logisticsBrandReturnRoutes.post(
  "/:brandReturnId/confirm",
  ...requireBrandOwner,
  logisticsBrandWriteRateLimit,
  validate({ params: brandReturnIdParamSchema }),
  logisticsBrandReturnController.confirmMine,
);

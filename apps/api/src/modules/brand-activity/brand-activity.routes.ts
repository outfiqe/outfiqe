import { Router } from "express";

import { requireActiveAuth } from "#middlewares/require-active-account.js";
import { validate } from "#middlewares/validate.js";
import { requireBrandWorker } from "#modules/crm-access/crm-access.middleware.js";

import { brandActivityController } from "./brand-activity.controller.js";
import { listBrandActivityQuerySchema } from "./brand-activity.schemas.js";

export const brandActivityRoutes = Router();

brandActivityRoutes.get(
  "/me/activity/filters",
  ...requireActiveAuth,
  requireBrandWorker,
  brandActivityController.listFilterOptions,
);

brandActivityRoutes.get(
  "/me/activity",
  ...requireActiveAuth,
  requireBrandWorker,
  validate({ query: listBrandActivityQuerySchema }),
  brandActivityController.list,
);

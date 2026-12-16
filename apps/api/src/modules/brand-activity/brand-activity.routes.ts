import { Router } from "express";

import { UserRole } from "#generated/prisma/enums.js";
import { requireActiveAuth } from "#middlewares/require-active-account.js";
import { requireRole } from "#middlewares/require-role.js";
import { validate } from "#middlewares/validate.js";

import { brandActivityController } from "./brand-activity.controller.js";
import { listBrandActivityQuerySchema } from "./brand-activity.schemas.js";

export const brandActivityRoutes = Router();

brandActivityRoutes.get(
  "/me/activity/filters",
  ...requireActiveAuth,
  requireRole(UserRole.BRAND_OWNER),
  brandActivityController.listFilterOptions,
);

brandActivityRoutes.get(
  "/me/activity",
  ...requireActiveAuth,
  requireRole(UserRole.BRAND_OWNER),
  validate({ query: listBrandActivityQuerySchema }),
  brandActivityController.list,
);

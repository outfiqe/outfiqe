import { Router } from "express";

import { validate } from "#middlewares/validate.js";
import { platformGuards } from "#modules/platform-access/platform-access.guards.js";

import { businessDetailsController } from "./business-details.controller.js";
import { businessDetailsSchema } from "./business-details.schemas.js";

export const businessDetailsRoutes = Router();

businessDetailsRoutes.get("/", businessDetailsController.read);

export const businessDetailsAdminRoutes = Router();

businessDetailsAdminRoutes.get(
  "/business-details",
  ...platformGuards.complianceRead,
  businessDetailsController.read,
);

businessDetailsAdminRoutes.put(
  "/business-details",
  ...platformGuards.complianceManage,
  validate({ body: businessDetailsSchema }),
  businessDetailsController.save,
);

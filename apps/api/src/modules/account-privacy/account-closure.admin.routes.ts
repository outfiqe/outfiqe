import { Router } from "express";

import { validate } from "#middlewares/validate.js";
import { platformGuards } from "#modules/platform-access/platform-access.guards.js";

import { accountClosureAdminController } from "./account-closure.admin.controller.js";
import {
  cancelClosureRequestSchema,
  closureRequestIdParamSchema,
  completeClosureRequestSchema,
  listClosureRequestsQuerySchema,
} from "./account-privacy.schemas.js";

export const accountClosureAdminRoutes = Router();

accountClosureAdminRoutes.get(
  "/account-closure-requests",
  ...platformGuards.complianceRead,
  validate({ query: listClosureRequestsQuerySchema }),
  accountClosureAdminController.list,
);

accountClosureAdminRoutes.post(
  "/account-closure-requests/:requestId/complete",
  ...platformGuards.complianceManage,
  validate({ params: closureRequestIdParamSchema, body: completeClosureRequestSchema }),
  accountClosureAdminController.complete,
);

accountClosureAdminRoutes.post(
  "/account-closure-requests/:requestId/cancel",
  ...platformGuards.complianceManage,
  validate({ params: closureRequestIdParamSchema, body: cancelClosureRequestSchema }),
  accountClosureAdminController.cancel,
);

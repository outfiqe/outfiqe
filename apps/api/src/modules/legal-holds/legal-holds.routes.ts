import { Router } from "express";

import { validate } from "#middlewares/validate.js";
import { platformGuards } from "#modules/platform-access/platform-access.guards.js";

import { legalHoldController } from "./legal-holds.controller.js";
import {
  createLegalHoldSchema,
  extendLegalHoldReviewSchema,
  legalHoldIdParamSchema,
  listLegalHoldsQuerySchema,
  releaseLegalHoldSchema,
} from "./legal-holds.schemas.js";

export const legalHoldRoutes = Router();

legalHoldRoutes.post(
  "/legal-holds",
  ...platformGuards.legalHoldsManage,
  validate({ body: createLegalHoldSchema }),
  legalHoldController.open,
);

legalHoldRoutes.get(
  "/legal-holds",
  ...platformGuards.legalHoldsManage,
  validate({ query: listLegalHoldsQuerySchema }),
  legalHoldController.list,
);

legalHoldRoutes.get(
  "/legal-holds/:holdId",
  ...platformGuards.legalHoldsManage,
  validate({ params: legalHoldIdParamSchema }),
  legalHoldController.get,
);

legalHoldRoutes.patch(
  "/legal-holds/:holdId/review",
  ...platformGuards.legalHoldsManage,
  validate({ params: legalHoldIdParamSchema, body: extendLegalHoldReviewSchema }),
  legalHoldController.extendReview,
);

legalHoldRoutes.post(
  "/legal-holds/:holdId/release",
  ...platformGuards.legalHoldsManage,
  validate({ params: legalHoldIdParamSchema, body: releaseLegalHoldSchema }),
  legalHoldController.release,
);

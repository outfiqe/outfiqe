import { Router } from "express";

import { rateLimitHandleChangesOnly } from "#middlewares/handle-change-rate-limit.js";
import { optionalAuth } from "#middlewares/optional-auth.js";
import { requireAuth } from "#middlewares/require-auth.js";
import { validate } from "#middlewares/validate.js";

import { creatorController } from "./creator.controller.js";
import {
  autocompleteQuerySchema,
  creatorHandleParamSchema,
  listCreatorLooksQuerySchema,
  searchCreatorsQuerySchema,
  updateCreatorProfileSchema,
} from "./creator.schemas.js";

export const creatorRoutes = Router();

creatorRoutes.get("/me", requireAuth, creatorController.me);
creatorRoutes.patch(
  "/me",
  requireAuth,
  rateLimitHandleChangesOnly,
  validate({ body: updateCreatorProfileSchema }),
  creatorController.updateMe,
);
creatorRoutes.get(
  "/by-handle/:handle",
  optionalAuth,
  validate({ params: creatorHandleParamSchema }),
  creatorController.getPublicByHandle,
);
creatorRoutes.get(
  "/by-handle/:handle/looks",
  optionalAuth,
  validate({ params: creatorHandleParamSchema, query: listCreatorLooksQuerySchema }),
  creatorController.listLooksByHandle,
);
creatorRoutes.get(
  "/autocomplete",
  validate({ query: autocompleteQuerySchema }),
  creatorController.autocomplete,
);
creatorRoutes.get(
  "/search",
  validate({ query: searchCreatorsQuerySchema }),
  creatorController.search,
);

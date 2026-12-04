import { Router } from "express";

import { CLICK_TRACKING_LIMIT } from "#constants/request-limits.constants.js";
import { optionalAuth } from "#middlewares/optional-auth.js";
import { rateLimit } from "#middlewares/rate-limit.js";
import { requireAuth } from "#middlewares/require-auth.js";
import { validate } from "#middlewares/validate.js";

import { creatorLinkController } from "./creator-link.controller.js";
import {
  createExternalLinkSchema,
  createInternalLinkSchema,
  linkIdParamSchema,
  linkTokenParamSchema,
  listMyLinksQuerySchema,
  recordLinkClickSchema,
} from "./creator-link.schemas.js";

const linkClickRateLimit = rateLimit({
  namespace: "creator-link-click",
  windowMs: CLICK_TRACKING_LIMIT.WINDOW_MS,
  max: CLICK_TRACKING_LIMIT.MAX_REQUESTS,
  keyGenerator: (req) => req.ip,
});

export const creatorLinkRoutes = Router();

creatorLinkRoutes.get(
  "/mine",
  requireAuth,
  validate({ query: listMyLinksQuerySchema }),
  creatorLinkController.listMine,
);

creatorLinkRoutes.post(
  "/internal",
  requireAuth,
  validate({ body: createInternalLinkSchema }),
  creatorLinkController.createInternal,
);

creatorLinkRoutes.post(
  "/external",
  requireAuth,
  validate({ body: createExternalLinkSchema }),
  creatorLinkController.getOrCreateExternal,
);

creatorLinkRoutes.delete(
  "/:id",
  requireAuth,
  validate({ params: linkIdParamSchema }),
  creatorLinkController.remove,
);

creatorLinkRoutes.post(
  "/:token/click",
  linkClickRateLimit,
  optionalAuth,
  validate({ params: linkTokenParamSchema, body: recordLinkClickSchema }),
  creatorLinkController.recordClick,
);

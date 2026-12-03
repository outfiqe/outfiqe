import { Router } from "express";

import { rateLimit } from "#middlewares/rate-limit.js";
import { requireActiveAuth } from "#middlewares/require-active-account.js";
import { requireAuth, requireAuthPrincipal } from "#middlewares/require-auth.js";
import { validate } from "#middlewares/validate.js";

import {
  MUSE_APPLICATION_SUBMIT_MAX_PER_WINDOW,
  MUSE_APPLICATION_SUBMIT_RATE_LIMIT_NAMESPACE,
  MUSE_APPLICATION_SUBMIT_WINDOW_MS,
} from "./muse-application.constants.js";
import { museApplicationController } from "./muse-application.controller.js";
import {
  createMuseApplicationSchema,
  updateMuseApplicationSchema,
} from "./muse-application.schemas.js";

const museApplicationSubmitRateLimit = rateLimit({
  namespace: MUSE_APPLICATION_SUBMIT_RATE_LIMIT_NAMESPACE,
  windowMs: MUSE_APPLICATION_SUBMIT_WINDOW_MS,
  max: MUSE_APPLICATION_SUBMIT_MAX_PER_WINDOW,
  keyGenerator: (_req, res) => requireAuthPrincipal(res).userId,
  message: "You've submitted too many muse applications today. Please try again tomorrow.",
});

export const museApplicationRoutes = Router();

museApplicationRoutes.post(
  "/",
  ...requireActiveAuth,
  validate({ body: createMuseApplicationSchema }),
  museApplicationSubmitRateLimit,
  museApplicationController.submit,
);

museApplicationRoutes.get("/me", requireAuth, museApplicationController.getMine);

museApplicationRoutes.patch(
  "/me",
  ...requireActiveAuth,
  validate({ body: updateMuseApplicationSchema }),
  museApplicationController.updateMine,
);

museApplicationRoutes.post("/me/withdraw", requireAuth, museApplicationController.withdrawMine);

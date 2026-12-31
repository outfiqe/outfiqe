import { Router } from "express";

import { rateLimit } from "#middlewares/rate-limit.js";
import { requireActiveAuth } from "#middlewares/require-active-account.js";
import { requireAuth, requireAuthPrincipal } from "#middlewares/require-auth.js";
import { validate } from "#middlewares/validate.js";
import { platformGuards } from "#modules/platform-access/platform-access.guards.js";

import {
  MUSE_APPLICATION_SUBMIT_MAX_PER_WINDOW,
  MUSE_APPLICATION_SUBMIT_RATE_LIMIT_NAMESPACE,
  MUSE_APPLICATION_SUBMIT_WINDOW_MS,
} from "./muse-application.constants.js";
import { museApplicationController } from "./muse-application.controller.js";
import { museApplicationReviewController } from "./muse-application.review.controller.js";
import {
  addMuseApplicationNoteSchema,
  createMuseApplicationSchema,
  listMuseApplicationsQuerySchema,
  museApplicationIdParamSchema,
  rejectMuseApplicationSchema,
  requestMuseApplicationInfoSchema,
  updateMuseApplicationSchema,
} from "./muse-application.schemas.js";
import {
  MUSE_ELIGIBILITY_READ_MAX_PER_WINDOW,
  MUSE_ELIGIBILITY_READ_RATE_LIMIT_NAMESPACE,
  MUSE_ELIGIBILITY_READ_WINDOW_MS,
} from "./muse-eligibility.constants.js";
import { museInviteController } from "./muse-invite.controller.js";
import {
  countMuseInvitesQuerySchema,
  createMuseInviteSchema,
  listMuseInvitesQuerySchema,
  museInviteIdParamSchema,
} from "./muse-invite.schemas.js";

const museApplicationSubmitRateLimit = rateLimit({
  namespace: MUSE_APPLICATION_SUBMIT_RATE_LIMIT_NAMESPACE,
  windowMs: MUSE_APPLICATION_SUBMIT_WINDOW_MS,
  max: MUSE_APPLICATION_SUBMIT_MAX_PER_WINDOW,
  keyGenerator: (_req, res) => requireAuthPrincipal(res).userId,
  message: "You've submitted too many muse applications today. Please try again tomorrow.",
});

const museEligibilityReadRateLimit = rateLimit({
  namespace: MUSE_ELIGIBILITY_READ_RATE_LIMIT_NAMESPACE,
  windowMs: MUSE_ELIGIBILITY_READ_WINDOW_MS,
  max: MUSE_ELIGIBILITY_READ_MAX_PER_WINDOW,
  keyGenerator: (_req, res) => requireAuthPrincipal(res).userId,
  message: "You're checking too often. Please try again in a minute.",
});

export const museApplicationRoutes = Router();

museApplicationRoutes.post(
  "/",
  ...requireActiveAuth,
  validate({ body: createMuseApplicationSchema }),
  museApplicationSubmitRateLimit,
  museApplicationController.submit,
);

museApplicationRoutes.get(
  "/eligibility",
  requireAuth,
  museEligibilityReadRateLimit,
  museApplicationController.getEligibility,
);

museApplicationRoutes.get("/me", requireAuth, museApplicationController.getMine);

museApplicationRoutes.patch(
  "/me",
  ...requireActiveAuth,
  validate({ body: updateMuseApplicationSchema }),
  museApplicationController.updateMine,
);

museApplicationRoutes.post("/me/withdraw", requireAuth, museApplicationController.withdrawMine);

museApplicationRoutes.post(
  "/invites",
  ...platformGuards.creatorsManage,
  validate({ body: createMuseInviteSchema }),
  museInviteController.create,
);

museApplicationRoutes.get(
  "/invites",
  ...platformGuards.creatorsRead,
  validate({ query: listMuseInvitesQuerySchema }),
  museInviteController.list,
);

museApplicationRoutes.get(
  "/invites/counts",
  ...platformGuards.creatorsRead,
  validate({ query: countMuseInvitesQuerySchema }),
  museInviteController.countByStatus,
);

museApplicationRoutes.delete(
  "/invites/:id",
  ...platformGuards.creatorsManage,
  validate({ params: museInviteIdParamSchema }),
  museInviteController.revoke,
);

museApplicationRoutes.get(
  "/",
  ...platformGuards.creatorsRead,
  validate({ query: listMuseApplicationsQuerySchema }),
  museApplicationReviewController.list,
);

museApplicationRoutes.get(
  "/:id",
  ...platformGuards.creatorsRead,
  validate({ params: museApplicationIdParamSchema }),
  museApplicationReviewController.getDetail,
);

museApplicationRoutes.post(
  "/:id/start-review",
  ...platformGuards.creatorsManage,
  validate({ params: museApplicationIdParamSchema }),
  museApplicationReviewController.startReview,
);

museApplicationRoutes.post(
  "/:id/approve",
  ...platformGuards.creatorsManage,
  validate({ params: museApplicationIdParamSchema }),
  museApplicationReviewController.approve,
);

museApplicationRoutes.post(
  "/:id/reject",
  ...platformGuards.creatorsManage,
  validate({ params: museApplicationIdParamSchema, body: rejectMuseApplicationSchema }),
  museApplicationReviewController.reject,
);

museApplicationRoutes.post(
  "/:id/request-info",
  ...platformGuards.creatorsManage,
  validate({ params: museApplicationIdParamSchema, body: requestMuseApplicationInfoSchema }),
  museApplicationReviewController.requestInfo,
);

museApplicationRoutes.post(
  "/:id/reopen",
  ...platformGuards.creatorsManage,
  validate({ params: museApplicationIdParamSchema }),
  museApplicationReviewController.reopen,
);

museApplicationRoutes.post(
  "/:id/notes",
  ...platformGuards.creatorsManage,
  validate({ params: museApplicationIdParamSchema, body: addMuseApplicationNoteSchema }),
  museApplicationReviewController.addNote,
);

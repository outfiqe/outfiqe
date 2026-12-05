import { millisecondsInHour } from "date-fns/constants";
import { Router } from "express";

import { rateLimit } from "#middlewares/rate-limit.js";
import { getAuthPrincipal, requireAuth } from "#middlewares/require-auth.js";
import { validate } from "#middlewares/validate.js";

import {
  CLOSURE_REQUEST_RATE_LIMIT_MAX_REQUESTS,
  DATA_EXPORT_RATE_LIMIT_MAX_REQUESTS,
} from "./account-privacy.constants.js";
import { accountPrivacyController } from "./account-privacy.controller.js";
import { requireAccountHolder } from "./account-privacy.guards.js";
import { createClosureRequestSchema } from "./account-privacy.schemas.js";

const buildHourlyUserRateLimit = (namespace: string, max: number) =>
  rateLimit({
    namespace,
    windowMs: millisecondsInHour,
    max,
    keyGenerator: (_req, res) => getAuthPrincipal(res)?.userId,
    message: "Too many attempts. Please try again later.",
  });

const dataExportRateLimit = buildHourlyUserRateLimit(
  "account-data-export",
  DATA_EXPORT_RATE_LIMIT_MAX_REQUESTS,
);

const closureRequestRateLimit = buildHourlyUserRateLimit(
  "account-closure-request",
  CLOSURE_REQUEST_RATE_LIMIT_MAX_REQUESTS,
);

export const accountPrivacyRoutes = Router();

accountPrivacyRoutes.get(
  "/data-export",
  requireAuth,
  requireAccountHolder,
  dataExportRateLimit,
  accountPrivacyController.exportData,
);

accountPrivacyRoutes.get(
  "/closure-request",
  requireAuth,
  accountPrivacyController.getClosureRequest,
);

accountPrivacyRoutes.post(
  "/closure-request",
  requireAuth,
  requireAccountHolder,
  closureRequestRateLimit,
  validate({ body: createClosureRequestSchema }),
  accountPrivacyController.requestClosure,
);

accountPrivacyRoutes.delete(
  "/closure-request",
  requireAuth,
  requireAccountHolder,
  closureRequestRateLimit,
  accountPrivacyController.cancelClosureRequest,
);

import { millisecondsInHour } from "date-fns/constants";
import { Router } from "express";

import { rateLimit } from "#middlewares/rate-limit.js";
import { getAuthPrincipal, requireAuth } from "#middlewares/require-auth.js";
import { validate } from "#middlewares/validate.js";

import {
  CLOSURE_CODE_IP_RATE_LIMIT_MAX_REQUESTS,
  CLOSURE_CODE_IP_RATE_LIMIT_WINDOW_MS,
  CLOSURE_CODE_REQUEST_RATE_LIMIT_MAX_REQUESTS,
  CLOSURE_REQUEST_RATE_LIMIT_MAX_REQUESTS,
  DATA_EXPORT_RATE_LIMIT_MAX_REQUESTS,
  REOPEN_IP_RATE_LIMIT_MAX_REQUESTS,
  REOPEN_IP_RATE_LIMIT_WINDOW_MS,
} from "./account-privacy.constants.js";
import { accountPrivacyController } from "./account-privacy.controller.js";
import { requireAccountHolder } from "./account-privacy.guards.js";
import {
  createClosureRequestSchema,
  reopenAccountSchema,
  sendClosureCodeSchema,
} from "./account-privacy.schemas.js";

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

const closureCodeUserRateLimit = buildHourlyUserRateLimit(
  "account-closure-code",
  CLOSURE_CODE_REQUEST_RATE_LIMIT_MAX_REQUESTS,
);

const closureCodeIpRateLimit = rateLimit({
  namespace: "account-closure-code-ip",
  windowMs: CLOSURE_CODE_IP_RATE_LIMIT_WINDOW_MS,
  max: CLOSURE_CODE_IP_RATE_LIMIT_MAX_REQUESTS,
  keyGenerator: (req) => req.ip,
  message: "Too many attempts to confirm account closure. Please try again in 15 minutes.",
});

const reopenIpRateLimit = rateLimit({
  namespace: "account-reopen-ip",
  windowMs: REOPEN_IP_RATE_LIMIT_WINDOW_MS,
  max: REOPEN_IP_RATE_LIMIT_MAX_REQUESTS,
  keyGenerator: (req) => req.ip,
  message: "Too many attempts to reopen an account. Please try again in 15 minutes.",
});

export const accountPrivacyRoutes = Router();

accountPrivacyRoutes.post(
  "/reopen",
  reopenIpRateLimit,
  validate({ body: reopenAccountSchema }),
  accountPrivacyController.reopenAccount,
);

accountPrivacyRoutes.get(
  "/closure-options",
  requireAuth,
  accountPrivacyController.getClosureOptions,
);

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
  "/closure-code",
  requireAuth,
  requireAccountHolder,
  closureCodeIpRateLimit,
  closureCodeUserRateLimit,
  validate({ body: sendClosureCodeSchema }),
  accountPrivacyController.sendClosureCode,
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

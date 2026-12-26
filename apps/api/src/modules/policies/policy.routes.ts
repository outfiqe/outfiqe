import { Router } from "express";

import { rateLimit } from "#middlewares/rate-limit.js";
import { getAuthPrincipal, requireAuth } from "#middlewares/require-auth.js";
import { validate } from "#middlewares/validate.js";

import {
  ACCEPTANCE_RATE_LIMIT_MAX_REQUESTS,
  ACCEPTANCE_RATE_LIMIT_WINDOW_MS,
} from "./policy.constants.js";
import { policyController } from "./policy.controller.js";
import {
  acceptPoliciesSchema,
  documentTypeParamSchema,
  ownAcceptancesQuerySchema,
  ownStatusQuerySchema,
  publicVersionParamSchema,
  versionHistoryQuerySchema,
} from "./policy.schemas.js";

const acceptanceRateLimit = rateLimit({
  namespace: "policy-acceptance",
  windowMs: ACCEPTANCE_RATE_LIMIT_WINDOW_MS,
  max: ACCEPTANCE_RATE_LIMIT_MAX_REQUESTS,
  keyGenerator: (_req, res) => getAuthPrincipal(res)?.userId,
  message: "Too many attempts. Please wait a few minutes and try again.",
});

export const policyRoutes = Router();

policyRoutes.get("/current", policyController.listCurrent);
policyRoutes.get(
  "/me/status",
  requireAuth,
  validate({ query: ownStatusQuerySchema }),
  policyController.getMyStatus,
);
policyRoutes.get(
  "/me/acceptances",
  requireAuth,
  validate({ query: ownAcceptancesQuerySchema }),
  policyController.listMyAcceptances,
);
policyRoutes.post(
  "/me/acceptances",
  requireAuth,
  acceptanceRateLimit,
  validate({ body: acceptPoliciesSchema }),
  policyController.accept,
);
policyRoutes.get(
  "/:documentType",
  validate({ params: documentTypeParamSchema }),
  policyController.getCurrent,
);
policyRoutes.get(
  "/:documentType/versions",
  validate({ params: documentTypeParamSchema, query: versionHistoryQuerySchema }),
  policyController.listHistory,
);
policyRoutes.get(
  "/:documentType/versions/:versionNumber",
  validate({ params: publicVersionParamSchema }),
  policyController.getVersion,
);

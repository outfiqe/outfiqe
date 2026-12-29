import { millisecondsInHour } from "date-fns/constants";
import { Router } from "express";

import { rateLimit } from "#middlewares/rate-limit.js";
import { requireActiveAuth } from "#middlewares/require-active-account.js";
import { getAuthPrincipal } from "#middlewares/require-auth.js";
import { validate } from "#middlewares/validate.js";
import { requirePlatformRole } from "#modules/platform-access/platform-access.middleware.js";
import { requirePlatformNavItem } from "#modules/platform-nav-access/platform-nav-access.middleware.js";

import { withdrawController } from "./withdraw.controller.js";
import {
  approveWithdrawRequestSchema,
  countAdminWithdrawRequestsQuerySchema,
  createWithdrawRequestSchema,
  listAdminWithdrawRequestsQuerySchema,
  listWithdrawRequestsQuerySchema,
  markWithdrawRequestPaidSchema,
  ownerTypeQuerySchema,
  rejectWithdrawRequestSchema,
  updateWithdrawPolicySchema,
  withdrawRequestIdParamSchema,
} from "./withdraw.schemas.js";

const CREATE_WINDOW_MS = millisecondsInHour;
const CREATE_MAX_REQUESTS = 5;

const createWithdrawRequestRateLimit = rateLimit({
  namespace: "withdraw-request-create",
  windowMs: CREATE_WINDOW_MS,
  max: CREATE_MAX_REQUESTS,
  keyGenerator: (_req, res) => getAuthPrincipal(res)?.userId,
  message: "Too many withdrawal attempts. Please wait a moment and try again.",
});

const requireWithdrawRequestsRead = [
  ...requirePlatformRole("platform:withdraw:read", "platform:withdraw:manage"),
  requirePlatformNavItem("withdraw-requests"),
];
const requireWithdrawRequestsMutationAdmin = [
  ...requirePlatformRole("platform:withdraw:manage"),
  requirePlatformNavItem("withdraw-requests"),
];
const requireWithdrawPolicyAdmin = [
  ...requirePlatformRole("platform:withdraw:manage"),
  requirePlatformNavItem("withdraw-policy"),
];

export const withdrawRoutes = Router();

withdrawRoutes.get(
  "/admin/requests",
  ...requireWithdrawRequestsRead,
  validate({ query: listAdminWithdrawRequestsQuerySchema }),
  withdrawController.listAllAdmin,
);

withdrawRoutes.get(
  "/admin/requests/counts",
  ...requireWithdrawRequestsRead,
  validate({ query: countAdminWithdrawRequestsQuerySchema }),
  withdrawController.countAllAdmin,
);

withdrawRoutes.patch(
  "/admin/requests/:id/approve",
  ...requireWithdrawRequestsMutationAdmin,
  validate({ params: withdrawRequestIdParamSchema, body: approveWithdrawRequestSchema }),
  withdrawController.approve,
);

withdrawRoutes.patch(
  "/admin/requests/:id/reject",
  ...requireWithdrawRequestsMutationAdmin,
  validate({ params: withdrawRequestIdParamSchema, body: rejectWithdrawRequestSchema }),
  withdrawController.reject,
);

withdrawRoutes.patch(
  "/admin/requests/:id/mark-paid",
  ...requireWithdrawRequestsMutationAdmin,
  validate({ params: withdrawRequestIdParamSchema, body: markWithdrawRequestPaidSchema }),
  withdrawController.markPaid,
);

withdrawRoutes.put(
  "/admin/policy",
  ...requireWithdrawPolicyAdmin,
  validate({ body: updateWithdrawPolicySchema }),
  withdrawController.updatePolicy,
);

withdrawRoutes.get(
  "/policy",
  ...requireActiveAuth,
  validate({ query: ownerTypeQuerySchema }),
  withdrawController.getPolicy,
);

withdrawRoutes.get(
  "/eligibility",
  ...requireActiveAuth,
  validate({ query: ownerTypeQuerySchema }),
  withdrawController.getEligibility,
);

withdrawRoutes.post(
  "/requests",
  ...requireActiveAuth,
  createWithdrawRequestRateLimit,
  validate({ body: createWithdrawRequestSchema }),
  withdrawController.createRequest,
);

withdrawRoutes.get(
  "/requests",
  ...requireActiveAuth,
  validate({ query: listWithdrawRequestsQuerySchema }),
  withdrawController.listMine,
);

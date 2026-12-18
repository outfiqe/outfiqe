import { millisecondsInHour } from "date-fns/constants";
import { Router } from "express";

import {
  bankAccountIdParamSchema,
  listAdminBankAccountsQuerySchema,
} from "#lib/bank-account-body.schemas.js";
import { rateLimit } from "#middlewares/rate-limit.js";
import { getAuthPrincipal, requireAuth } from "#middlewares/require-auth.js";
import { validate } from "#middlewares/validate.js";
import { platformGuards } from "#modules/platform-access/platform-access.guards.js";

import {
  BANK_DETAILS_CODE_IP_RATE_LIMIT_MAX_REQUESTS,
  BANK_DETAILS_CODE_IP_RATE_LIMIT_WINDOW_MS,
  BANK_DETAILS_CODE_USER_RATE_LIMIT_MAX_REQUESTS,
  BANK_DETAILS_CODE_USER_RATE_LIMIT_WINDOW_MS,
} from "./brand-bank-account.constants.js";
import { brandBankAccountController } from "./brand-bank-account.controller.js";
import {
  createBrandBankAccountBodySchema,
  setDefaultBrandBankAccountBodySchema,
} from "./brand-bank-account.schemas.js";

const CREATE_WINDOW_MS = millisecondsInHour;
const CREATE_MAX_REQUESTS = 10;

const createBrandBankAccountRateLimit = rateLimit({
  namespace: "brand-bank-account-create",
  windowMs: CREATE_WINDOW_MS,
  max: CREATE_MAX_REQUESTS,
  keyGenerator: (_req, res) => getAuthPrincipal(res)?.userId,
  message: "Too many bank account changes. Please wait a moment and try again.",
});

const bankDetailsCodeUserRateLimit = rateLimit({
  namespace: "brand-bank-details-code",
  windowMs: BANK_DETAILS_CODE_USER_RATE_LIMIT_WINDOW_MS,
  max: BANK_DETAILS_CODE_USER_RATE_LIMIT_MAX_REQUESTS,
  keyGenerator: (_req, res) => getAuthPrincipal(res)?.userId,
  message: "Too many attempts. Please try again later.",
});

const bankDetailsCodeIpRateLimit = rateLimit({
  namespace: "brand-bank-details-code-ip",
  windowMs: BANK_DETAILS_CODE_IP_RATE_LIMIT_WINDOW_MS,
  max: BANK_DETAILS_CODE_IP_RATE_LIMIT_MAX_REQUESTS,
  keyGenerator: (req) => req.ip,
  message: "Too many attempts to confirm bank details. Please try again in 15 minutes.",
});

export const brandBankAccountRoutes = Router();

brandBankAccountRoutes.post(
  "/confirmation-code",
  requireAuth,
  bankDetailsCodeIpRateLimit,
  bankDetailsCodeUserRateLimit,
  brandBankAccountController.sendConfirmationCode,
);

brandBankAccountRoutes.post(
  "/",
  requireAuth,
  createBrandBankAccountRateLimit,
  validate({ body: createBrandBankAccountBodySchema }),
  brandBankAccountController.create,
);

brandBankAccountRoutes.get("/", requireAuth, brandBankAccountController.list);

brandBankAccountRoutes.patch(
  "/:id/default",
  requireAuth,
  validate({ params: bankAccountIdParamSchema, body: setDefaultBrandBankAccountBodySchema }),
  brandBankAccountController.setDefault,
);

brandBankAccountRoutes.patch(
  "/:id/verify",
  ...platformGuards.withdrawManage,
  validate({ params: bankAccountIdParamSchema }),
  brandBankAccountController.verify,
);

brandBankAccountRoutes.get(
  "/:id/reveal",
  ...platformGuards.withdrawManage,
  validate({ params: bankAccountIdParamSchema }),
  brandBankAccountController.reveal,
);

brandBankAccountRoutes.get(
  "/admin",
  ...platformGuards.withdrawRead,
  validate({ query: listAdminBankAccountsQuerySchema }),
  brandBankAccountController.listAllAdmin,
);

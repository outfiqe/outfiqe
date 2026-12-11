import type { Request } from "express";
import { Router } from "express";

import { cache } from "#middlewares/cache.js";
import { rateLimit } from "#middlewares/rate-limit.js";
import { validate } from "#middlewares/validate.js";
import { nepalBankController } from "#modules/nepal-banks/nepal-bank.controller.js";
import { CACHE_TTL } from "#redis/redis.keys.js";

import {
  CLOSURE_PAYOUT_BANKS_IP_RATE_LIMIT_MAX_REQUESTS,
  CLOSURE_PAYOUT_LINK_RATE_LIMIT_WINDOW_MS,
  CLOSURE_PAYOUT_SUBMIT_IP_RATE_LIMIT_MAX_REQUESTS,
  CLOSURE_PAYOUT_SUBMIT_LINK_RATE_LIMIT_MAX_REQUESTS,
  CLOSURE_PAYOUT_VERIFY_IP_RATE_LIMIT_MAX_REQUESTS,
  CLOSURE_PAYOUT_VERIFY_LINK_RATE_LIMIT_MAX_REQUESTS,
} from "./account-privacy.constants.js";
import {
  closurePayoutLinkTokenSchema,
  submitClosurePayoutDetailsSchema,
} from "./account-privacy.schemas.js";
import { closurePayoutLinkController } from "./closure-payout-link.controller.js";
import { hashClosurePayoutLinkToken } from "./closure-payout-link.token.js";

const RATE_LIMIT_MESSAGE = "Too many attempts. Please try again later.";

const readTokenHash = (req: Request): string | undefined => {
  const parsedBody = closurePayoutLinkTokenSchema.safeParse(req.body);
  return parsedBody.success ? hashClosurePayoutLinkToken(parsedBody.data.token) : undefined;
};

const buildLinkRateLimits = (namespace: string, ipMax: number, linkMax: number) => [
  rateLimit({
    namespace: `${namespace}-ip`,
    windowMs: CLOSURE_PAYOUT_LINK_RATE_LIMIT_WINDOW_MS,
    max: ipMax,
    keyGenerator: (req) => req.ip,
    message: RATE_LIMIT_MESSAGE,
  }),
  rateLimit({
    namespace: `${namespace}-link`,
    windowMs: CLOSURE_PAYOUT_LINK_RATE_LIMIT_WINDOW_MS,
    max: linkMax,
    keyGenerator: readTokenHash,
    message: RATE_LIMIT_MESSAGE,
  }),
];

const banksIpRateLimit = rateLimit({
  namespace: "closure-payout-banks-ip",
  windowMs: CLOSURE_PAYOUT_LINK_RATE_LIMIT_WINDOW_MS,
  max: CLOSURE_PAYOUT_BANKS_IP_RATE_LIMIT_MAX_REQUESTS,
  keyGenerator: (req) => req.ip,
  message: RATE_LIMIT_MESSAGE,
});

const nepalBanksPublicCache = cache({
  namespace: "nepal-banks",
  ttlSeconds: CACHE_TTL.NEPAL_BANKS_PUBLIC,
  successMessage: "Banks.",
});

export const closurePayoutLinkRoutes = Router();

closurePayoutLinkRoutes.get(
  "/payout-details/banks",
  banksIpRateLimit,
  nepalBanksPublicCache,
  nepalBankController.listActive,
);

closurePayoutLinkRoutes.post(
  "/payout-details/verify",
  ...buildLinkRateLimits(
    "closure-payout-verify",
    CLOSURE_PAYOUT_VERIFY_IP_RATE_LIMIT_MAX_REQUESTS,
    CLOSURE_PAYOUT_VERIFY_LINK_RATE_LIMIT_MAX_REQUESTS,
  ),
  validate({ body: closurePayoutLinkTokenSchema }),
  closurePayoutLinkController.verify,
);

closurePayoutLinkRoutes.post(
  "/payout-details",
  ...buildLinkRateLimits(
    "closure-payout-submit",
    CLOSURE_PAYOUT_SUBMIT_IP_RATE_LIMIT_MAX_REQUESTS,
    CLOSURE_PAYOUT_SUBMIT_LINK_RATE_LIMIT_MAX_REQUESTS,
  ),
  validate({ body: submitClosurePayoutDetailsSchema }),
  closurePayoutLinkController.submitDetails,
);

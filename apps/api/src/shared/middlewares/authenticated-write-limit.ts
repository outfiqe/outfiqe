import type { NextFunction, Request, Response } from "express";

import { SAFE_HTTP_METHODS } from "#constants/http.constants.js";
import { AUTHENTICATED_WRITE_LIMIT } from "#constants/request-limits.constants.js";
import type { AuthPrincipal } from "#types/token.types.js";

import { rateLimit } from "./rate-limit.js";

const authenticatedWriteRateLimit = rateLimit({
  namespace: AUTHENTICATED_WRITE_LIMIT.NAMESPACE,
  windowMs: AUTHENTICATED_WRITE_LIMIT.WINDOW_MS,
  max: AUTHENTICATED_WRITE_LIMIT.MAX_REQUESTS,
  keyGenerator: (_req, res) => {
    const principal: AuthPrincipal | undefined = res.locals.auth;
    return principal?.userId;
  },
  message: "You're making changes very quickly. Please wait a moment and try again.",
});

export const limitAuthenticatedWrite = async (req: Request, res: Response, next: NextFunction) => {
  if (SAFE_HTTP_METHODS.has(req.method) || res.locals.isAuthenticatedWriteCounted) return next();

  res.locals.isAuthenticatedWriteCounted = true;
  await authenticatedWriteRateLimit(req, res, next);
};

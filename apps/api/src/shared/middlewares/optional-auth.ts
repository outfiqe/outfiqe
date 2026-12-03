import type { NextFunction, Request, Response } from "express";

import { describeRouteHandler } from "#lib/route-docs.utils.js";

import { isBlockedByReadOnlyImpersonation } from "./impersonation-access.js";
import { resolveOptionalPrincipal } from "./resolve-optional-principal.js";

const BEARER_PREFIX = "Bearer ";

export const optionalAuth = async (req: Request, res: Response, next: NextFunction) => {
  const authHeader = req.headers.authorization;
  if (!authHeader?.startsWith(BEARER_PREFIX)) return next();

  const token = authHeader.slice(BEARER_PREFIX.length).trim();
  if (!token) return next();

  const principal = await resolveOptionalPrincipal(token);
  if (principal && !isBlockedByReadOnlyImpersonation(principal, req.method)) {
    res.locals.auth = principal;
  }

  next();
};

describeRouteHandler(optionalAuth, { kind: "auth", isRequired: false });

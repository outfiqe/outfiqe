import type { NextFunction, Request, Response } from "express";
import jwt from "jsonwebtoken";

import { HTTP_STATUS } from "#constants/http.constants.js";
import { describeRouteHandler } from "#lib/route-docs.utils.js";
import { isAccessTokenPayload, verifyToken } from "#lib/verify-token.utils.js";
import type { AuthPrincipal } from "#types/token.types.js";

import { accountSetupRequiredError, isBlockedByAccountSetup } from "./account-setup-gate.js";
import { limitAuthenticatedWrite } from "./authenticated-write-limit.js";
import { AppError } from "./error-handler.js";
import { isBlockedByReadOnlyImpersonation } from "./impersonation-access.js";
import { resolveImpersonation } from "./resolve-impersonation.js";

const BEARER_PREFIX = "Bearer ";
const UNAUTHORIZED_MESSAGE = "Authentication required.";

export const requireAuth = async (req: Request, res: Response, next: NextFunction) => {
  const authHeader = req.headers.authorization;

  if (!authHeader?.startsWith(BEARER_PREFIX)) {
    return next(new AppError("UNAUTHORIZED", UNAUTHORIZED_MESSAGE, HTTP_STATUS.UNAUTHORIZED));
  }

  const token = authHeader.slice(BEARER_PREFIX.length).trim();
  if (!token) {
    return next(new AppError("UNAUTHORIZED", UNAUTHORIZED_MESSAGE, HTTP_STATUS.UNAUTHORIZED));
  }

  let decoded;
  try {
    decoded = verifyToken(token);
  } catch (error) {
    if (error instanceof jwt.TokenExpiredError) {
      return next(
        new AppError(
          "TOKEN_EXPIRED",
          "Your session has expired. Please sign in again.",
          HTTP_STATUS.UNAUTHORIZED,
        ),
      );
    }
    return next(new AppError("UNAUTHORIZED", UNAUTHORIZED_MESSAGE, HTTP_STATUS.UNAUTHORIZED));
  }

  if (!isAccessTokenPayload(decoded) || !decoded.role) {
    return next(new AppError("UNAUTHORIZED", UNAUTHORIZED_MESSAGE, HTTP_STATUS.UNAUTHORIZED));
  }

  const principal: AuthPrincipal = { userId: decoded.sub, role: decoded.role };

  if (decoded.act?.via === "impersonation") {
    try {
      principal.impersonation = await resolveImpersonation(decoded.act, decoded.sub);
    } catch (error) {
      return next(error);
    }

    if (isBlockedByReadOnlyImpersonation(principal, req.method)) {
      return next(
        new AppError(
          "IMPERSONATION_READ_ONLY",
          "This action isn't allowed during a read-only impersonation session.",
          HTTP_STATUS.FORBIDDEN,
        ),
      );
    }
  }

  const requestPath = `${req.baseUrl}${req.path}`;
  if (isBlockedByAccountSetup(decoded.accountSetupRequired, req.method, requestPath)) {
    return next(accountSetupRequiredError());
  }

  res.locals.auth = principal;
  await limitAuthenticatedWrite(req, res, next);
};

describeRouteHandler(requireAuth, { kind: "auth", isRequired: true });

export const getAuthPrincipal = (res: Response): AuthPrincipal | undefined => res.locals.auth;

export const requireAuthPrincipal = (res: Response): AuthPrincipal => {
  const principal = getAuthPrincipal(res);
  if (!principal) throw new Error("reached without an auth principal");
  return principal;
};

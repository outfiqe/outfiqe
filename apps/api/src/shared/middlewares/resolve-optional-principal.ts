import jwt from "jsonwebtoken";

import { isAccessTokenPayload, verifyToken } from "#lib/verify-token.utils.js";
import logger from "#lib/winston.utils.js";
import { AppError } from "#middlewares/error-handler.js";
import { resolveImpersonation } from "#middlewares/resolve-impersonation.js";
import { describeError } from "#redis/redis.utils.js";
import type { AuthPrincipal } from "#types/token.types.js";

export const resolveOptionalPrincipal = async (token: string): Promise<AuthPrincipal | null> => {
  try {
    const decoded = verifyToken(token);
    if (!isAccessTokenPayload(decoded) || !decoded.role || decoded.accountSetupRequired) {
      return null;
    }

    const principal: AuthPrincipal = { userId: decoded.sub, role: decoded.role };
    if (decoded.act?.via !== "impersonation") return principal;

    const impersonation = await resolveImpersonation(decoded.act, decoded.sub);
    return { ...principal, impersonation };
  } catch (error) {
    const isRejectedToken = error instanceof jwt.JsonWebTokenError || error instanceof AppError;
    if (!isRejectedToken) {
      logger.error(`Optional authentication failed: ${describeError(error)}`);
    }
    return null;
  }
};

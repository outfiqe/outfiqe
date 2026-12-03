import jwt from "jsonwebtoken";
import type { ExtendedError } from "socket.io";

import { isAccessTokenPayload, verifyToken } from "#lib/verify-token.utils.js";
import logger from "#lib/winston.utils.js";
import { AppError } from "#middlewares/error-handler.js";
import { resolveImpersonation } from "#middlewares/resolve-impersonation.js";
import { describeError } from "#redis/redis.utils.js";
import type { AuthPrincipal } from "#types/token.types.js";

import type { SocketData } from "./socket.types.js";

type AuthenticatingSocket = {
  handshake: { auth: Record<string, unknown> };
  data: SocketData;
};

const resolveSocketPrincipal = async (token: string): Promise<AuthPrincipal | null> => {
  try {
    const decoded = verifyToken(token);
    if (!isAccessTokenPayload(decoded) || !decoded.role) return null;

    const principal: AuthPrincipal = { userId: decoded.sub, role: decoded.role };
    if (decoded.act?.via !== "impersonation") return principal;

    const impersonation = await resolveImpersonation(decoded.act, decoded.sub);
    return { ...principal, impersonation };
  } catch (error) {
    const isRejectedToken = error instanceof jwt.JsonWebTokenError || error instanceof AppError;
    if (!isRejectedToken) {
      logger.error(`Socket authentication failed: ${describeError(error)}`);
    }
    return null;
  }
};

export const socketAuth = async (
  socket: AuthenticatingSocket,
  next: (err?: ExtendedError) => void,
) => {
  const { token } = socket.handshake.auth;
  const { data } = socket;

  data.auth = typeof token === "string" && token ? await resolveSocketPrincipal(token) : null;

  next();
};

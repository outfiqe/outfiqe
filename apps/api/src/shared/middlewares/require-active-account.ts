import type { NextFunction, Request, Response } from "express";

import { HTTP_STATUS } from "#constants/http.constants.js";
import logger from "#lib/winston.utils.js";
import { isAccountMarkedClosed } from "#redis/closed-account.js";
import { redis } from "#redis/redis.client.js";
import { redisKeys } from "#redis/redis.keys.js";
import { describeError } from "#redis/redis.utils.js";

import { requireAuth, requireAuthPrincipal } from "./require-auth.js";

type SuspensionFlag = { reason: string; expiresAt: string | null };

const isSuspensionFlag = (value: unknown): value is SuspensionFlag =>
  typeof value === "object" &&
  value !== null &&
  typeof (value as { reason?: unknown }).reason === "string";

export const requireActiveAccount = async (
  _req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  const { userId } = requireAuthPrincipal(res);

  if (await isAccountMarkedClosed(userId)) {
    res.status(HTTP_STATUS.FORBIDDEN).json({
      success: false,
      message: "This account has been closed.",
      code: "ACCOUNT_CLOSED",
    });
    return;
  }

  try {
    const raw = await redis.get(redisKeys.suspendedUser(userId));
    if (raw) {
      const parsed: unknown = JSON.parse(raw);
      const { reason, expiresAt } = isSuspensionFlag(parsed)
        ? parsed
        : { reason: "This account has been suspended.", expiresAt: null };

      res.status(HTTP_STATUS.FORBIDDEN).json({
        success: false,
        message: "This account has been suspended.",
        code: "ACCOUNT_SUSPENDED",
        details: { reason, expiresAt },
      });
      return;
    }
  } catch (error) {
    logger.error(`Suspension flag check failed for user ${userId}: ${describeError(error)}`);
  }

  next();
};

export const requireActiveAuth = [requireAuth, requireActiveAccount] as const;

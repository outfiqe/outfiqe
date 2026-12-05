import { unlink } from "node:fs/promises";

import { isStaffUserRole } from "@outfiqe/utils";
import { formatDistanceStrict } from "date-fns";
import { millisecondsInSecond } from "date-fns/constants";
import type { NextFunction, Request, Response } from "express";

import { env } from "#config/env.config.js";
import { HTTP_STATUS } from "#constants/http.constants.js";
import {
  UPLOAD_CONCURRENCY_LIMIT,
  UPLOAD_DISK_RETRY_AFTER_SECONDS,
  UPLOAD_ERROR,
  UPLOAD_REQUEST_LIMIT,
  UPLOAD_VOLUME_LIMIT,
} from "#constants/request-limits.constants.js";
import { UserRole } from "#generated/prisma/enums.js";
import { createConcurrencySlots } from "#lib/concurrency-slots.utils.js";
import { readFreeDiskMegabytes } from "#lib/disk-space.utils.js";
import { describeRouteHandler } from "#lib/route-docs.utils.js";
import logger from "#lib/winston.utils.js";
import { redis } from "#redis/redis.client.js";
import { redisKeys } from "#redis/redis.keys.js";
import { describeError } from "#redis/redis.utils.js";
import { resolvedUploadsDir } from "#storage/storage.factory.js";
import type { AuthPrincipal } from "#types/token.types.js";

import { AppError } from "./error-handler.js";
import { rateLimit } from "./rate-limit.js";
import { getAuthPrincipal, requireAuthPrincipal } from "./require-auth.js";

const RETRY_AFTER_HEADER = "Retry-After";
const WITHIN_EVERY_ALLOWANCE = 0;
const NO_BYTES = 0;
const FIRST_KEY_POSITION = 1;

const uploadSlots = createConcurrencySlots({
  maxPerOwner: UPLOAD_CONCURRENCY_LIMIT.MAX_PER_USER,
  maxTotal: UPLOAD_CONCURRENCY_LIMIT.MAX_PER_PROCESS,
});

export const refuseUploadsWhenDiskIsLow = async (
  _req: Request,
  res: Response,
  next: NextFunction,
) => {
  const { UPLOADS_MIN_FREE_DISK_MEGABYTES: minimumFreeMegabytes } = env;

  try {
    const freeMegabytes = await readFreeDiskMegabytes(resolvedUploadsDir);
    if (freeMegabytes < minimumFreeMegabytes) {
      logger.error(
        `Uploads paused: ${freeMegabytes} MB free, ${minimumFreeMegabytes} MB required.`,
      );
      res.setHeader(RETRY_AFTER_HEADER, UPLOAD_DISK_RETRY_AFTER_SECONDS);
      return next(
        new AppError(
          UPLOAD_ERROR.PAUSED.code,
          UPLOAD_ERROR.PAUSED.message,
          HTTP_STATUS.SERVICE_UNAVAILABLE,
        ),
      );
    }
  } catch (error) {
    logger.error(`Free disk space check failed: ${describeError(error)}`);
  }

  next();
};

export const holdUploadSlot = (req: Request, res: Response, next: NextFunction) => {
  if (res.closed || req.socket.destroyed) return;

  const { userId } = requireAuthPrincipal(res);
  const slotClaim = uploadSlots.claim(userId);

  if (!slotClaim.isGranted) {
    const isOwnLimit = slotClaim.fullScope === "owner";
    const { code, message } = isOwnLimit ? UPLOAD_ERROR.ALREADY_IN_PROGRESS : UPLOAD_ERROR.BUSY;
    res.setHeader(RETRY_AFTER_HEADER, UPLOAD_CONCURRENCY_LIMIT.RETRY_AFTER_SECONDS);
    return next(
      new AppError(
        code,
        message,
        isOwnLimit ? HTTP_STATUS.TOO_MANY_REQUESTS : HTTP_STATUS.SERVICE_UNAVAILABLE,
      ),
    );
  }

  res.once("close", slotClaim.release);
  next();
};

const uploadRequestRateLimit = rateLimit({
  namespace: UPLOAD_REQUEST_LIMIT.NAMESPACE,
  windowMs: UPLOAD_REQUEST_LIMIT.WINDOW_MS,
  max: UPLOAD_REQUEST_LIMIT.MAX_REQUESTS,
  keyGenerator: (_req, res) => getAuthPrincipal(res)?.userId,
  errorCode: UPLOAD_ERROR.LIMIT_REACHED.code,
  message: UPLOAD_ERROR.LIMIT_REACHED.message,
});

export const guardUploadIntake = [
  refuseUploadsWhenDiskIsLow,
  holdUploadSlot,
  uploadRequestRateLimit,
] as const;

const listReceivedFiles = (req: Request): Express.Multer.File[] => {
  if (req.file) return [req.file];
  return Array.isArray(req.files) ? req.files : [];
};

const discardTempFiles = async (files: Express.Multer.File[]): Promise<void> => {
  await Promise.all(
    files.map(async ({ path: tempFilePath }) => {
      if (!tempFilePath) return;
      await unlink(tempFilePath).catch((error: unknown) => {
        logger.warn(`Refused upload's temp file was not deleted: ${describeError(error)}`);
      });
    }),
  );
};

const listVolumeAllowances = ({ userId, role }: AuthPrincipal, clientIp: string | undefined) => {
  const isVerifiedAccount = role === UserRole.BRAND_OWNER || isStaffUserRole(role);
  const { USER_HOURLY, USER_DAILY, NETWORK_DAILY } = isVerifiedAccount
    ? UPLOAD_VOLUME_LIMIT.VERIFIED
    : UPLOAD_VOLUME_LIMIT.STANDARD;

  return [
    { ...USER_HOURLY, identifier: userId },
    { ...USER_DAILY, identifier: userId },
    ...(clientIp ? [{ ...NETWORK_DAILY, identifier: clientIp }] : []),
  ];
};

const describeRefusal = (limitMessage: string, retryAfterMs: number): string => {
  const wait = formatDistanceStrict(0, retryAfterMs, { roundingMethod: "ceil" });
  return `${limitMessage} Please try again in ${wait}.`;
};

const findExceededAllowance = async (
  receivedBytes: number,
  principal: AuthPrincipal,
  clientIp: string | undefined,
) => {
  const allowances = listVolumeAllowances(principal, clientIp);
  const keys = allowances.map(({ namespace, identifier }) =>
    redisKeys.rateLimit(namespace, identifier),
  );

  try {
    const [exceededPosition, ttlMs] = await redis.consumeAllowances(
      keys.length,
      ...keys,
      receivedBytes,
      ...allowances.flatMap(({ maxBytes, windowMs }) => [maxBytes, windowMs]),
    );
    if (exceededPosition === WITHIN_EVERY_ALLOWANCE) return null;

    const exceeded = allowances[exceededPosition - FIRST_KEY_POSITION];
    if (!exceeded) return null;
    return { ...exceeded, retryAfterMs: ttlMs > 0 ? ttlMs : exceeded.windowMs };
  } catch (error) {
    logger.error(
      `Upload volume check failed for user ${principal.userId}: ${describeError(error)}`,
    );
    return null;
  }
};

export const enforceUploadVolume = async (req: Request, res: Response, next: NextFunction) => {
  const receivedFiles = listReceivedFiles(req);
  const receivedBytes = receivedFiles.reduce((total, { size }) => total + size, NO_BYTES);
  if (receivedBytes === NO_BYTES) return next();

  const principal = requireAuthPrincipal(res);
  const exceeded = await findExceededAllowance(receivedBytes, principal, req.ip);
  if (!exceeded) return next();

  await discardTempFiles(receivedFiles);
  res.setHeader(RETRY_AFTER_HEADER, Math.ceil(exceeded.retryAfterMs / millisecondsInSecond));
  next(
    new AppError(
      UPLOAD_ERROR.LIMIT_REACHED.code,
      describeRefusal(exceeded.message, exceeded.retryAfterMs),
      HTTP_STATUS.TOO_MANY_REQUESTS,
    ),
  );
};

describeRouteHandler(enforceUploadVolume, { kind: "upload-capacity" });

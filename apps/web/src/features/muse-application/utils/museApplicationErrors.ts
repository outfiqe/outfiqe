import { z } from "zod";

import { ApiClientError } from "@/shared/lib/apiClient";
import { getErrorMessage } from "@/shared/lib/errorMessages";

import { MUSE_APPLICATION_ERROR_CODE } from "../constants/museApplication.constants";
import { formatMuseDate } from "./museApplicationDates";

const MESSAGE_BY_ERROR_CODE: Record<string, string> = {
  [MUSE_APPLICATION_ERROR_CODE.TERMS_OUTDATED]:
    "The muse terms were just updated. Read the latest terms, then send your application again.",
  [MUSE_APPLICATION_ERROR_CODE.ALREADY_A_MUSE]: "You're already a muse.",
  [MUSE_APPLICATION_ERROR_CODE.ACTIVE_APPLICATION_EXISTS]:
    "You already have an application in review.",
  [MUSE_APPLICATION_ERROR_CODE.SOCIAL_PROFILE_ALREADY_SUBMITTED]:
    "That profile is already part of another application. Check the username, or apply with outfit photos instead.",
  [MUSE_APPLICATION_ERROR_CODE.INVALID_SOCIAL_PROFILE]:
    "That doesn't look like a valid username or link for the platform you picked.",
  [MUSE_APPLICATION_ERROR_CODE.PHOTO_UNUSABLE]:
    "One of your photos didn't upload properly. Remove it and add it again.",
  [MUSE_APPLICATION_ERROR_CODE.DUPLICATE_PHOTO]:
    "You added the same photo more than once. Each photo must be different.",
  [MUSE_APPLICATION_ERROR_CODE.STAFF_CANNOT_APPLY]:
    "Team and brand accounts can't apply to be a muse.",
  [MUSE_APPLICATION_ERROR_CODE.MUSE_NOT_ELIGIBLE]:
    "You haven't reached the requirements to apply yet.",
  [MUSE_APPLICATION_ERROR_CODE.RATE_LIMITED]:
    "You've sent a few applications today. Please try again tomorrow.",
  [MUSE_APPLICATION_ERROR_CODE.APPLICATION_NOT_EDITABLE]:
    "You can only change an application when we've asked you for more information.",
  [MUSE_APPLICATION_ERROR_CODE.APPLICATION_NOT_WITHDRAWABLE]:
    "This application has already been decided or withdrawn.",
};

const ERROR_CODES_THAT_MEAN_THE_STATUS_CHANGED: readonly string[] = [
  MUSE_APPLICATION_ERROR_CODE.ACTIVE_APPLICATION_EXISTS,
  MUSE_APPLICATION_ERROR_CODE.ALREADY_A_MUSE,
  MUSE_APPLICATION_ERROR_CODE.STAFF_CANNOT_APPLY,
  MUSE_APPLICATION_ERROR_CODE.MUSE_NOT_ELIGIBLE,
  MUSE_APPLICATION_ERROR_CODE.REAPPLY_COOLDOWN,
  MUSE_APPLICATION_ERROR_CODE.APPLICATION_NOT_EDITABLE,
  MUSE_APPLICATION_ERROR_CODE.APPLICATION_NOT_WITHDRAWABLE,
];

const ERROR_CODES_THAT_NEED_THE_FORM: readonly string[] = [
  MUSE_APPLICATION_ERROR_CODE.SOCIAL_PROFILE_ALREADY_SUBMITTED,
  MUSE_APPLICATION_ERROR_CODE.INVALID_SOCIAL_PROFILE,
  MUSE_APPLICATION_ERROR_CODE.PHOTO_UNUSABLE,
  MUSE_APPLICATION_ERROR_CODE.DUPLICATE_PHOTO,
  MUSE_APPLICATION_ERROR_CODE.TERMS_OUTDATED,
];

const reapplyDetailsSchema = z.object({ reapplyAllowedAt: z.string() });

const readReapplyAllowedAt = (details: unknown): string | null => {
  const { success, data } = reapplyDetailsSchema.safeParse(details);
  return success ? data.reapplyAllowedAt : null;
};

export const getMuseApplicationErrorMessage = (error: unknown): string => {
  if (!(error instanceof ApiClientError)) return getErrorMessage(error);

  if (error.code === MUSE_APPLICATION_ERROR_CODE.REAPPLY_COOLDOWN) {
    const reapplyAllowedAt = readReapplyAllowedAt(error.details);
    return reapplyAllowedAt
      ? `You can apply again from ${formatMuseDate(reapplyAllowedAt)}.`
      : "You can apply again once the waiting period after your last application is over.";
  }

  return MESSAGE_BY_ERROR_CODE[error.code] ?? getErrorMessage(error);
};

export const doesErrorMeanStatusChanged = (error: unknown): boolean =>
  error instanceof ApiClientError && ERROR_CODES_THAT_MEAN_THE_STATUS_CHANGED.includes(error.code);

export const doesErrorNeedFormFix = (error: unknown): boolean =>
  error instanceof ApiClientError && ERROR_CODES_THAT_NEED_THE_FORM.includes(error.code);

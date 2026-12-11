import { HTTP_STATUS } from "#constants/http.constants.js";
import { AppError } from "#middlewares/error-handler.js";

export const legalHoldErrors = {
  notFound: () =>
    new AppError("LEGAL_HOLD_NOT_FOUND", "Legal hold not found.", HTTP_STATUS.NOT_FOUND),

  targetNotFound: () =>
    new AppError(
      "LEGAL_HOLD_TARGET_NOT_FOUND",
      "That content no longer exists, so there is nothing left to hold.",
      HTTP_STATUS.NOT_FOUND,
    ),

  alreadyHeld: () =>
    new AppError(
      "LEGAL_HOLD_ALREADY_ACTIVE",
      "This content already has an active legal hold.",
      HTTP_STATUS.CONFLICT,
    ),

  alreadyReleased: () =>
    new AppError(
      "LEGAL_HOLD_ALREADY_RELEASED",
      "This legal hold was already released.",
      HTTP_STATUS.CONFLICT,
    ),

  reviewDateInPast: () =>
    new AppError(
      "LEGAL_HOLD_REVIEW_DATE_IN_PAST",
      "The review date must be in the future.",
      HTTP_STATUS.BAD_REQUEST,
    ),
};

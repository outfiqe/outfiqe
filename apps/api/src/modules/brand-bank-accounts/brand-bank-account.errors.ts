import { HTTP_STATUS } from "#constants/http.constants.js";
import { AppError } from "#middlewares/error-handler.js";

export const brandBankAccountErrors = {
  notFound: () => new AppError("NOT_FOUND", "Bank account not found.", HTTP_STATUS.NOT_FOUND),

  codeInvalid: () =>
    new AppError(
      "BANK_DETAILS_CODE_INVALID",
      "That code is incorrect or has expired. Check your email or ask for a new code.",
      HTTP_STATUS.BAD_REQUEST,
    ),

  codeBurned: () =>
    new AppError(
      "BANK_DETAILS_CODE_TOO_MANY_ATTEMPTS",
      "Too many incorrect codes. Ask for a new code.",
      HTTP_STATUS.TOO_MANY_REQUESTS,
    ),

  codeCooldown: (retryAfterSeconds: number) =>
    new AppError(
      "BANK_DETAILS_CODE_COOLDOWN",
      "A code was sent a moment ago. Wait a minute before asking for another.",
      HTTP_STATUS.TOO_MANY_REQUESTS,
      { retryAfterSeconds },
    ),

  codeUnavailable: () =>
    new AppError(
      "BANK_DETAILS_CODE_UNAVAILABLE",
      "We couldn't send your code right now. Please try again shortly.",
      HTTP_STATUS.SERVICE_UNAVAILABLE,
    ),
};

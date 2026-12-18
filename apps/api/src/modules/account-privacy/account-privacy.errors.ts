import type { AccountClosureBlocker } from "@outfiqe/types";

import { HTTP_STATUS } from "#constants/http.constants.js";
import { AppError } from "#middlewares/error-handler.js";

export const accountPrivacyErrors = {
  closureBlocked: (reasons: AccountClosureBlocker[]) =>
    new AppError(
      "CLOSURE_BLOCKED",
      "This account can't be closed yet because something is still unsettled, such as an undelivered or recently delivered order.",
      HTTP_STATUS.CONFLICT,
      {
        reasons,
      },
    ),

  passwordRequired: () =>
    new AppError(
      "PASSWORD_REQUIRED",
      "Enter your current password to close your account.",
      HTTP_STATUS.BAD_REQUEST,
    ),

  incorrectPassword: () =>
    new AppError(
      "INVALID_CURRENT_PASSWORD",
      "Your current password is incorrect.",
      HTTP_STATUS.FORBIDDEN,
    ),

  closureCodeInvalid: () =>
    new AppError(
      "CLOSURE_CODE_INVALID",
      "That code is incorrect or has expired. Check your email or ask for a new code.",
      HTTP_STATUS.BAD_REQUEST,
    ),

  closureCodeBurned: () =>
    new AppError(
      "CLOSURE_CODE_TOO_MANY_ATTEMPTS",
      "Too many incorrect codes. Ask for a new code.",
      HTTP_STATUS.TOO_MANY_REQUESTS,
    ),

  closureCodeCooldown: (retryAfterSeconds: number) =>
    new AppError(
      "CLOSURE_CODE_COOLDOWN",
      "A code was sent a moment ago. Wait a minute before asking for another.",
      HTTP_STATUS.TOO_MANY_REQUESTS,
      { retryAfterSeconds },
    ),

  closureCodeUnavailable: () =>
    new AppError(
      "CLOSURE_CODE_UNAVAILABLE",
      "We couldn't send your code right now. Please try again shortly.",
      HTTP_STATUS.SERVICE_UNAVAILABLE,
    ),

  smallBalanceNotForfeitable: () =>
    new AppError(
      "SMALL_BALANCE_NOT_FORFEITABLE",
      "Your balance changed or can't be given up this way. Reload the page and try again.",
      HTTP_STATUS.CONFLICT,
    ),

  closureHeldForRestrictedAccount: () =>
    new AppError(
      "CLOSURE_HELD_ACCOUNT_RESTRICTED",
      "This account is suspended or banned, so the request stays open and the account is not closed.",
      HTTP_STATUS.CONFLICT,
    ),

  closureConflict: () =>
    new AppError(
      "CLOSURE_CONFLICT",
      "Something changed on this account just now. Please try again.",
      HTTP_STATUS.CONFLICT,
    ),

  reopenLinkInvalid: () =>
    new AppError(
      "REOPEN_LINK_INVALID",
      "This reopen link is invalid or has expired.",
      HTTP_STATUS.BAD_REQUEST,
    ),

  requestNotFound: () =>
    new AppError("CLOSURE_REQUEST_NOT_FOUND", "Closure request not found.", HTTP_STATUS.NOT_FOUND),

  erasureNotStarted: () =>
    new AppError(
      "ERASURE_NOT_STARTED",
      "Erasure has not started for this closure request.",
      HTTP_STATUS.NOT_FOUND,
    ),

  identityRecordNotFound: () =>
    new AppError(
      "IDENTITY_RECORD_NOT_FOUND",
      "No restricted identity record exists for this account.",
      HTTP_STATUS.NOT_FOUND,
    ),

  requestAlreadyResolved: () =>
    new AppError(
      "CLOSURE_REQUEST_ALREADY_RESOLVED",
      "This closure request has already been resolved.",
      HTTP_STATUS.CONFLICT,
    ),

  cannotCloseAdmin: () =>
    new AppError(
      "CANNOT_CLOSE_ADMIN",
      "Remove this person from the platform team before closing the account.",
      HTTP_STATUS.FORBIDDEN,
    ),

  shopStillOpen: () =>
    new AppError(
      "SHOP_STILL_OPEN",
      "Suspend this person's shop before closing the account.",
      HTTP_STATUS.CONFLICT,
    ),

  finalPayoutEarningsPending: () =>
    new AppError(
      "FINAL_PAYOUT_EARNINGS_PENDING",
      "Some earnings are not available yet. Wait until they are, then try again.",
      HTTP_STATUS.CONFLICT,
    ),

  finalPayoutWithdrawalOpen: () =>
    new AppError(
      "FINAL_PAYOUT_WITHDRAWAL_OPEN",
      "A withdrawal for this person is already open. Wait until it is paid or rejected.",
      HTTP_STATUS.CONFLICT,
    ),

  finalPayoutNoBalance: () =>
    new AppError(
      "FINAL_PAYOUT_NO_BALANCE",
      "This person has no balance to pay out.",
      HTTP_STATUS.CONFLICT,
    ),

  finalPayoutNoBankAccount: () =>
    new AppError(
      "FINAL_PAYOUT_NO_BANK_ACCOUNT",
      "This person has no verified bank account to pay into.",
      HTTP_STATUS.CONFLICT,
    ),

  finalPayoutAccountRestricted: () =>
    new AppError(
      "FINAL_PAYOUT_ACCOUNT_RESTRICTED",
      "This account is suspended or banned, so no payout can be made for it.",
      HTTP_STATUS.CONFLICT,
    ),

  finalPayoutBalanceWithdrawable: () =>
    new AppError(
      "FINAL_PAYOUT_BALANCE_WITHDRAWABLE",
      "This balance is above the withdrawal minimum, so the person withdraws it themselves.",
      HTTP_STATUS.CONFLICT,
    ),

  finalPayoutConflict: () =>
    new AppError(
      "FINAL_PAYOUT_CONFLICT",
      "Something changed on this account just now. Please try again.",
      HTTP_STATUS.CONFLICT,
    ),

  unavailableWhileImpersonating: () =>
    new AppError(
      "UNAVAILABLE_WHILE_IMPERSONATING",
      "Only the account holder can do this.",
      HTTP_STATUS.FORBIDDEN,
    ),
};

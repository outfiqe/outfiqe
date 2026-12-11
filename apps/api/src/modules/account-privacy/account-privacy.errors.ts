import type { AccountClosureBlocker } from "@outfiqe/types";

import { HTTP_STATUS } from "#constants/http.constants.js";
import { AppError } from "#middlewares/error-handler.js";

export const accountPrivacyErrors = {
  closureBlocked: (reasons: AccountClosureBlocker[]) =>
    new AppError(
      "CLOSURE_BLOCKED",
      "This account can't be closed yet because something is still unsettled, such as an undelivered or recently delivered order, or an unpaid balance.",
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

  closureEmailFailed: () =>
    new AppError(
      "CLOSURE_EMAIL_FAILED",
      "We couldn't send the email needed to reopen the account, so nothing was changed. Please try again later.",
      HTTP_STATUS.SERVICE_UNAVAILABLE,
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

  unavailableWhileImpersonating: () =>
    new AppError(
      "UNAVAILABLE_WHILE_IMPERSONATING",
      "Only the account holder can do this.",
      HTTP_STATUS.FORBIDDEN,
    ),

  closurePayoutLinkInvalid: () =>
    new AppError("CLOSURE_PAYOUT_LINK_INVALID", "This link is no longer valid.", HTTP_STATUS.GONE),

  closurePayoutLinkNotAllowed: () =>
    new AppError(
      "CLOSURE_PAYOUT_LINK_NOT_ALLOWED",
      "A bank details link can only be issued while this closure's payout is waiting for new details.",
      HTTP_STATUS.CONFLICT,
    ),

  closurePayoutLinkNotFound: () =>
    new AppError(
      "CLOSURE_PAYOUT_LINK_NOT_FOUND",
      "There is no active bank details link for this closure request.",
      HTTP_STATUS.NOT_FOUND,
    ),

  closurePayoutLinkEmailFailed: () =>
    new AppError(
      "CLOSURE_PAYOUT_LINK_EMAIL_FAILED",
      "We couldn't email the link, so it was not issued. Please try again later.",
      HTTP_STATUS.SERVICE_UNAVAILABLE,
    ),
};

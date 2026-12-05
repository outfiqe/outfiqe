import { HTTP_STATUS } from "#constants/http.constants.js";
import { AppError } from "#middlewares/error-handler.js";

export const accountPrivacyErrors = {
  requestNotFound: () =>
    new AppError("CLOSURE_REQUEST_NOT_FOUND", "Closure request not found.", HTTP_STATUS.NOT_FOUND),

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
};

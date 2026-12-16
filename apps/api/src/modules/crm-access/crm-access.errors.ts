import { HTTP_STATUS } from "#constants/http.constants.js";
import { AppError } from "#middlewares/error-handler.js";

export const crmAccessErrors = {
  membershipNotFound: () =>
    new AppError("MEMBERSHIP_NOT_FOUND", "Member not found.", HTTP_STATUS.NOT_FOUND),

  roleNotFound: () => new AppError("ROLE_NOT_FOUND", "Role not found.", HTTP_STATUS.NOT_FOUND),

  memberExists: () =>
    new AppError("MEMBER_EXISTS", "You already have CRM access.", HTTP_STATUS.CONFLICT),

  inviteNeedsStaffAccount: () =>
    new AppError(
      "INVITE_NEEDS_STAFF_ACCOUNT",
      "This invite can only be accepted by a staff account. Ask for the invite to be sent to a different email address.",
      HTTP_STATUS.FORBIDDEN,
    ),

  targetOwnerNotEligible: () =>
    new AppError(
      "TARGET_OWNER_NOT_ELIGIBLE",
      "Only a brand owner or staff account can own an organization.",
      HTTP_STATUS.UNPROCESSABLE_ENTITY,
    ),

  transferInvalid: () =>
    new AppError(
      "TRANSFER_INVALID",
      "This ownership transfer is no longer available.",
      HTTP_STATUS.CONFLICT,
    ),

  transferUserMismatch: () =>
    new AppError(
      "TRANSFER_USER_MISMATCH",
      "This ownership transfer wasn't addressed to you.",
      HTTP_STATUS.FORBIDDEN,
    ),

  roleInUse: () =>
    new AppError(
      "ROLE_IN_USE",
      "Reassign every member on this role before deleting it.",
      HTTP_STATUS.CONFLICT,
    ),
};

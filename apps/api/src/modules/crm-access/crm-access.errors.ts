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

  inviteNeedsShopperAccount: () =>
    new AppError(
      "INVITE_NEEDS_SHOPPER_ACCOUNT",
      "This invite can only be accepted by a regular Outfiqe shopper account. Ask for the invite to be sent to a different email address.",
      HTTP_STATUS.FORBIDDEN,
    ),

  brandOwnerOnly: () =>
    new AppError(
      "BRAND_OWNER_ONLY",
      "Only the brand owner can manage staff and roles.",
      HTTP_STATUS.FORBIDDEN,
    ),

  targetOwnerNotEligible: () =>
    new AppError(
      "TARGET_OWNER_NOT_ELIGIBLE",
      "Only a brand owner or staff account can own an organization.",
      HTTP_STATUS.UNPROCESSABLE_ENTITY,
    ),

  brandOwnerRequired: () =>
    new AppError(
      "BRAND_OWNER_REQUIRED",
      "A brand's workspace must be created for the brand's owner.",
      HTTP_STATUS.UNPROCESSABLE_ENTITY,
    ),

  brandHasNoOwner: () =>
    new AppError(
      "BRAND_HAS_NO_OWNER",
      "This brand has no owner account to invite.",
      HTTP_STATUS.CONFLICT,
    ),

  ownerHandoffNotNeeded: () =>
    new AppError(
      "OWNER_HANDOFF_NOT_NEEDED",
      "This workspace is already handed to its owner, or isn't a brand's workspace.",
      HTTP_STATUS.CONFLICT,
    ),

  organizationNotFound: () =>
    new AppError("ORGANIZATION_NOT_FOUND", "Workspace not found.", HTTP_STATUS.NOT_FOUND),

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

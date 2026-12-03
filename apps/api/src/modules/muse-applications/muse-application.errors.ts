import { HTTP_STATUS } from "#constants/http.constants.js";
import { AppError } from "#middlewares/error-handler.js";

export const museApplicationErrors = {
  termsOutdated: () =>
    new AppError(
      "TERMS_OUTDATED",
      "The muse terms were updated. Review the latest terms and submit again.",
      HTTP_STATUS.CONFLICT,
    ),

  alreadyAMuse: () =>
    new AppError("ALREADY_A_MUSE", "You're already an Outfiqe muse.", HTTP_STATUS.CONFLICT),

  activeApplicationExists: () =>
    new AppError(
      "ACTIVE_APPLICATION_EXISTS",
      "You already have a muse application in review.",
      HTTP_STATUS.CONFLICT,
    ),

  reapplyCooldown: (reapplyAllowedAt: Date) =>
    new AppError(
      "REAPPLY_COOLDOWN",
      "You can apply again once the waiting period after your last application is over.",
      HTTP_STATUS.CONFLICT,
      { reapplyAllowedAt },
    ),

  socialProfileAlreadySubmitted: () =>
    new AppError(
      "SOCIAL_PROFILE_ALREADY_SUBMITTED",
      "That social profile is already part of another muse application.",
      HTTP_STATUS.CONFLICT,
    ),

  invalidSocialProfile: () =>
    new AppError(
      "INVALID_SOCIAL_PROFILE",
      "That doesn't look like a valid profile link or handle for the platform you picked.",
      HTTP_STATUS.UNPROCESSABLE_ENTITY,
    ),

  photoUnusable: () =>
    new AppError(
      "PHOTO_UNUSABLE",
      "One of your photos didn't upload properly. Remove it and upload it again.",
      HTTP_STATUS.UNPROCESSABLE_ENTITY,
    ),

  duplicatePhoto: () =>
    new AppError(
      "DUPLICATE_PHOTO",
      "You added the same photo more than once. Each photo must be different.",
      HTTP_STATUS.UNPROCESSABLE_ENTITY,
    ),

  fieldNotApplicable: () =>
    new AppError(
      "FIELD_NOT_APPLICABLE",
      "That change doesn't apply to the way you applied.",
      HTTP_STATUS.UNPROCESSABLE_ENTITY,
    ),

  applicationNotFound: () =>
    new AppError(
      "APPLICATION_NOT_FOUND",
      "You haven't submitted a muse application.",
      HTTP_STATUS.NOT_FOUND,
    ),

  applicationNotEditable: () =>
    new AppError(
      "APPLICATION_NOT_EDITABLE",
      "This application can only be edited when we've asked you for more information.",
      HTTP_STATUS.CONFLICT,
    ),

  applicationNotWithdrawable: () =>
    new AppError(
      "APPLICATION_NOT_WITHDRAWABLE",
      "This application has already been decided or withdrawn.",
      HTTP_STATUS.CONFLICT,
    ),

  reviewApplicationNotFound: () =>
    new AppError("APPLICATION_NOT_FOUND", "Muse application not found.", HTTP_STATUS.NOT_FOUND),

  applicationAlreadyDecided: () =>
    new AppError(
      "APPLICATION_ALREADY_DECIDED",
      "This application has already been decided or withdrawn.",
      HTTP_STATUS.CONFLICT,
    ),

  invalidStatusTransition: () =>
    new AppError(
      "INVALID_STATUS_TRANSITION",
      "This action isn't available for the application's current status.",
      HTTP_STATUS.CONFLICT,
    ),

  reopenBlocked: () =>
    new AppError(
      "REOPEN_BLOCKED",
      "This application can't be reopened because the applicant has another application in review or the social profile is now part of another application.",
      HTTP_STATUS.CONFLICT,
    ),

  reopenWindowClosed: () =>
    new AppError(
      "REOPEN_WINDOW_CLOSED",
      "A rejection can only be reopened shortly after it was made.",
      HTTP_STATUS.CONFLICT,
    ),
};

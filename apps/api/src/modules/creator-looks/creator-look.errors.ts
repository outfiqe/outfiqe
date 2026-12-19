import { HTTP_STATUS } from "#constants/http.constants.js";
import { AppError } from "#middlewares/error-handler.js";

import { VALIDATION_STATUS } from "./creator-look.constants.js";

export const creatorLookErrors = {
  dropNotFound: () =>
    new AppError("LOOK_NOT_FOUND", "This drop no longer exists.", HTTP_STATUS.NOT_FOUND),

  tooManyTaggedProducts: (maxTaggedProducts: number) =>
    new AppError(
      "TOO_MANY_TAGGED_PRODUCTS",
      `A look can tag up to ${maxTaggedProducts} products.`,
      VALIDATION_STATUS,
    ),

  productNotAvailable: () =>
    new AppError(
      "PRODUCT_NOT_AVAILABLE",
      "One or more tagged products aren't available.",
      HTTP_STATUS.NOT_FOUND,
    ),

  imageRequired: () =>
    new AppError("VALIDATION_ERROR", "At least one image is required.", VALIDATION_STATUS),

  photoAssetRequired: () =>
    new AppError(
      "PHOTO_ASSET_REQUIRED",
      "Upload each new photo through the app before posting it.",
      VALIDATION_STATUS,
    ),

  photoSourceMismatch: () =>
    new AppError(
      "PHOTO_SOURCE_MISMATCH",
      "Each photo must be one you uploaded.",
      VALIDATION_STATUS,
    ),

  photoShapeMismatch: () =>
    new AppError(
      "PHOTO_SHAPE_MISMATCH",
      "Every photo in a post must match its shape.",
      VALIDATION_STATUS,
    ),

  brandAllowsMusesOnly: (productNames: string[]) =>
    new AppError(
      "TAGGING_BRAND_MUSES_ONLY",
      `Only muses can tag ${productNames.join(", ")}. Remove it from your tags to continue.`,
      HTTP_STATUS.FORBIDDEN,
    ),

  postingQuotaReached: () =>
    new AppError(
      "POSTING_QUOTA_REACHED",
      "You've reached today's posting limit. Please try again later.",
      HTTP_STATUS.TOO_MANY_REQUESTS,
    ),

  commentNotFound: () =>
    new AppError("COMMENT_NOT_FOUND", "This chime no longer exists.", HTTP_STATUS.NOT_FOUND),
};

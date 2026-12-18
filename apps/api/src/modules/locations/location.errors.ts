import { HTTP_STATUS } from "#constants/http.constants.js";
import { AppError } from "#middlewares/error-handler.js";

export const locationErrors = {
  notFound: () => new AppError("LOCATION_NOT_FOUND", "Location not found.", HTTP_STATUS.NOT_FOUND),

  nameTaken: () =>
    new AppError(
      "LOCATION_NAME_TAKEN",
      "An area with this name already exists here.",
      HTTP_STATUS.CONFLICT,
    ),

  seededReadOnly: () =>
    new AppError(
      "SEEDED_LOCATION_READ_ONLY",
      "Official locations can't be renamed. Only areas added by staff can.",
      HTTP_STATUS.CONFLICT,
    ),

  notSelectable: () =>
    new AppError(
      "LOCATION_NOT_SELECTABLE",
      "Pick a municipality or area from the list.",
      HTTP_STATUS.UNPROCESSABLE_ENTITY,
    ),

  notDeliverable: (label: string) =>
    new AppError(
      "LOCATION_NOT_DELIVERABLE",
      `We don't deliver to ${label} yet.`,
      HTTP_STATUS.UNPROCESSABLE_ENTITY,
    ),

  invalidAreaParent: () =>
    new AppError(
      "INVALID_AREA_PARENT",
      "An area can only be added under an active municipality or another area.",
      HTTP_STATUS.UNPROCESSABLE_ENTITY,
    ),
};

import { HTTP_STATUS } from "#constants/http.constants.js";
import { AppError } from "#middlewares/error-handler.js";

export const coverageErrors = {
  hubLocationNotInCountry: () =>
    new AppError(
      "PICKUP_LOCATION_NOT_IN_HUB_COUNTRY",
      "Every pickup place must be a known location in the hub's country.",
      HTTP_STATUS.UNPROCESSABLE_ENTITY,
    ),

  partnerLocationNotInCountry: () =>
    new AppError(
      "PARTNER_LOCATION_NOT_IN_COUNTRY",
      "Every delivery place must be a known location in the partner's country.",
      HTTP_STATUS.UNPROCESSABLE_ENTITY,
    ),

  exclusionWithoutCoverage: () =>
    new AppError(
      "EXCLUSION_WITHOUT_COVERAGE",
      "A place can only be excluded when a bigger area containing it is included.",
      HTTP_STATUS.UNPROCESSABLE_ENTITY,
    ),
};

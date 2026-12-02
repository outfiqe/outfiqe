import { HTTP_STATUS } from "#constants/http.constants.js";
import { AppError } from "#middlewares/error-handler.js";

export const deliveryZoneErrors = {
  locationNotPriceable: () =>
    new AppError(
      "ZONE_LOCATION_NOT_PRICEABLE",
      "Each location must exist, be active and be in the zone's country.",
      HTTP_STATUS.UNPROCESSABLE_ENTITY,
    ),

  locationAlreadyPriced: () =>
    new AppError(
      "LOCATION_ALREADY_PRICED",
      "One of these locations already belongs to another zone.",
      HTTP_STATUS.CONFLICT,
    ),

  zoneNotFound: () =>
    new AppError("ZONE_NOT_FOUND", "Delivery zone not found.", HTTP_STATUS.NOT_FOUND),
};

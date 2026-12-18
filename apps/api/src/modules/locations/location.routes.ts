import { millisecondsInMinute } from "date-fns/constants";
import { Router } from "express";

import { rateLimit } from "#middlewares/rate-limit.js";
import { getAuthPrincipal } from "#middlewares/require-auth.js";
import { validate } from "#middlewares/validate.js";
import { platformGuards } from "#modules/platform-access/platform-access.guards.js";

import { locationController } from "./location.controller.js";
import {
  createAreaSchema,
  listCitiesQuerySchema,
  listLocationsQuerySchema,
  locationIdParamSchema,
  searchLocationsQuerySchema,
  searchManagedLocationsQuerySchema,
  updateLocationSchema,
} from "./location.schemas.js";

const LOOKUP_WINDOW_MS = millisecondsInMinute;
const LOOKUP_MAX_REQUESTS = 120;
const WRITE_WINDOW_MS = millisecondsInMinute;
const WRITE_MAX_REQUESTS = 30;

const publicLookupRateLimit = rateLimit({
  namespace: "locations-public-lookup",
  windowMs: LOOKUP_WINDOW_MS,
  max: LOOKUP_MAX_REQUESTS,
  keyGenerator: (req) => req.ip,
});

const staffWriteRateLimit = rateLimit({
  namespace: "locations-staff-write",
  windowMs: WRITE_WINDOW_MS,
  max: WRITE_MAX_REQUESTS,
  keyGenerator: (_req, res) => getAuthPrincipal(res)?.userId,
});

const staffReadRateLimit = rateLimit({
  namespace: "locations-staff-read",
  windowMs: LOOKUP_WINDOW_MS,
  max: LOOKUP_MAX_REQUESTS,
  keyGenerator: (_req, res) => getAuthPrincipal(res)?.userId,
});

export const locationRoutes = Router();

locationRoutes.get(
  "/search",
  publicLookupRateLimit,
  validate({ query: searchLocationsQuerySchema }),
  locationController.search,
);

locationRoutes.get(
  "/",
  publicLookupRateLimit,
  validate({ query: listLocationsQuerySchema }),
  locationController.listChildren,
);

locationRoutes.get(
  "/cities",
  publicLookupRateLimit,
  validate({ query: listCitiesQuerySchema }),
  locationController.listCities,
);

locationRoutes.get(
  "/manage",
  ...platformGuards.ordersManage,
  staffReadRateLimit,
  validate({ query: listLocationsQuerySchema }),
  locationController.listChildrenIncludingInactive,
);

locationRoutes.get(
  "/manage/search",
  ...platformGuards.ordersManage,
  staffReadRateLimit,
  validate({ query: searchManagedLocationsQuerySchema }),
  locationController.searchIncludingInactive,
);

locationRoutes.get(
  "/:locationId",
  publicLookupRateLimit,
  validate({ params: locationIdParamSchema }),
  locationController.getById,
);

locationRoutes.post(
  "/",
  ...platformGuards.ordersManage,
  staffWriteRateLimit,
  validate({ body: createAreaSchema }),
  locationController.createArea,
);

locationRoutes.patch(
  "/:locationId",
  ...platformGuards.ordersManage,
  staffWriteRateLimit,
  validate({ params: locationIdParamSchema, body: updateLocationSchema }),
  locationController.update,
);

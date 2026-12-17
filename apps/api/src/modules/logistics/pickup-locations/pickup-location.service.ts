import { BrandPermission } from "#constants/enums/brand-permission.enum.js";
import { HTTP_STATUS } from "#constants/http.constants.js";
import { prisma } from "#db/prisma.js";
import { requireBrandAccess } from "#lib/brand-guard.utils.js";
import { toE164PhoneNumber } from "#lib/phone.utils.js";
import { isUniqueConstraintError } from "#lib/prisma.utils.js";
import { AppError } from "#middlewares/error-handler.js";
import { locationService } from "#modules/locations/location.service.js";
import type { SelectableLocation } from "#modules/locations/location.types.js";
import { productRepository } from "#modules/products/product.repository.js";

import { logisticsErrors } from "../logistics.errors.js";
import { logisticsLocationCoverage } from "../logistics.location-coverage.js";
import { logisticsPickupLocationRepository } from "./pickup-location.repository.js";
import type { PickupLocationBody } from "./pickup-location.schemas.js";
import type { PickupLocationView } from "./pickup-location.types.js";
import { toPickupLocationView } from "./pickup-location.utils.js";

const MAX_PICKUP_LOCATIONS_PER_BRAND = 10;
const NO_LOCATIONS = 0;
const OLDEST_LOCATION_INDEX = 0;

const requireOwnedLocation = async (brandId: string, locationId: string) => {
  const location = await logisticsPickupLocationRepository.findActiveForBrand(brandId, locationId);
  if (!location) {
    throw logisticsErrors.pickupLocationNotFound();
  }
  return location;
};

const toLocationWriteFields = (
  { contactPhone, ...location }: PickupLocationBody,
  { locationId, label, countryCode }: SelectableLocation,
) => {
  const contactPhoneE164 = toE164PhoneNumber(contactPhone, countryCode);
  if (!contactPhoneE164) {
    throw new AppError(
      "INVALID_PHONE",
      "That contact phone number isn't valid for the location's country.",
      HTTP_STATUS.BAD_REQUEST,
    );
  }
  return {
    ...location,
    locationId,
    city: label,
    countryCode,
    landmark: location.landmark ?? null,
    latitude: location.latitude ?? null,
    longitude: location.longitude ?? null,
    openingNote: location.openingNote ?? null,
    contactPhoneE164,
  };
};

type PickupSite = { locationId: string | null };

const findCoveredLocationIds = async (sites: readonly PickupSite[]): Promise<Set<string>> => {
  const locationIds = sites.flatMap(({ locationId }) => (locationId === null ? [] : [locationId]));
  const hubIdsByLocationId =
    await logisticsLocationCoverage.findPickupHubIdsByLocationId(locationIds);
  return new Set(hubIdsByLocationId.keys());
};

const isSiteCovered = (site: PickupSite, coveredLocationIds: ReadonlySet<string>): boolean =>
  site.locationId !== null && coveredLocationIds.has(site.locationId);

const toViewWithCoverage = async (
  location: Parameters<typeof toPickupLocationView>[0],
): Promise<PickupLocationView> => {
  const coveredLocationIds = await findCoveredLocationIds([location]);
  return toPickupLocationView(location, isSiteCovered(location, coveredLocationIds));
};

const assertCoveredWhileProductsListed = async (
  brandId: string,
  nextDefaultSite: PickupSite,
): Promise<void> => {
  const coveredLocationIds = await findCoveredLocationIds([nextDefaultSite]);
  if (isSiteCovered(nextDefaultSite, coveredLocationIds)) return;
  if (await productRepository.hasListedProducts(brandId)) {
    throw logisticsErrors.pickupAddressMustStayCovered();
  }
};

const chooseReplacementDefault = async (
  brandId: string,
  removedLocationId: string,
): Promise<{ id: string } | null> => {
  const remainingLocations = (
    await logisticsPickupLocationRepository.listActiveForBrand(brandId)
  ).filter(({ id }) => id !== removedLocationId);
  const coveredLocationIds = await findCoveredLocationIds(remainingLocations);
  const coveredLocation = remainingLocations.find((location) =>
    isSiteCovered(location, coveredLocationIds),
  );
  if (coveredLocation) return coveredLocation;
  if (await productRepository.hasListedProducts(brandId)) {
    throw logisticsErrors.pickupAddressMustStayCovered();
  }
  return remainingLocations[OLDEST_LOCATION_INDEX] ?? null;
};

const createLocationAsDefaultWhenFirst = async (
  brandId: string,
  fields: ReturnType<typeof toLocationWriteFields>,
) => {
  const isFirstLocation =
    (await logisticsPickupLocationRepository.countActiveForBrand(brandId)) === NO_LOCATIONS;
  try {
    return await logisticsPickupLocationRepository.createLocation(
      prisma,
      brandId,
      fields,
      isFirstLocation,
    );
  } catch (error) {
    if (!isFirstLocation || !isUniqueConstraintError(error)) throw error;
    return logisticsPickupLocationRepository.createLocation(prisma, brandId, fields, false);
  }
};

export const logisticsPickupLocationService = {
  async listPickupLocations(userId: string): Promise<PickupLocationView[]> {
    const brandId = await requireBrandAccess(userId, BrandPermission.ORDERS_VIEW);
    const locations = await logisticsPickupLocationRepository.listActiveForBrand(brandId);
    const coveredLocationIds = await findCoveredLocationIds(locations);
    return locations.map((location) =>
      toPickupLocationView(location, isSiteCovered(location, coveredLocationIds)),
    );
  },

  async createPickupLocation(
    userId: string,
    body: PickupLocationBody,
  ): Promise<PickupLocationView> {
    const brandId = await requireBrandAccess(userId, BrandPermission.PICKUP_LOCATIONS_MANAGE);
    const selectableLocation = await locationService.findSelectableLocation(body.locationId);
    const activeLocationCount =
      await logisticsPickupLocationRepository.countActiveForBrand(brandId);
    if (activeLocationCount >= MAX_PICKUP_LOCATIONS_PER_BRAND) {
      throw new AppError(
        "PICKUP_LOCATION_LIMIT_REACHED",
        `A brand can have up to ${MAX_PICKUP_LOCATIONS_PER_BRAND} pickup locations.`,
        HTTP_STATUS.CONFLICT,
      );
    }
    const location = await createLocationAsDefaultWhenFirst(
      brandId,
      toLocationWriteFields(body, selectableLocation),
    );
    return toViewWithCoverage(location);
  },

  async updatePickupLocation(
    userId: string,
    locationId: string,
    body: PickupLocationBody,
  ): Promise<PickupLocationView> {
    const brandId = await requireBrandAccess(userId, BrandPermission.PICKUP_LOCATIONS_MANAGE);
    const { isDefault } = await requireOwnedLocation(brandId, locationId);
    const selectableLocation = await locationService.findSelectableLocation(body.locationId);
    const writeFields = toLocationWriteFields(body, selectableLocation);
    if (isDefault) await assertCoveredWhileProductsListed(brandId, writeFields);
    const location = await logisticsPickupLocationRepository.updateLocation(
      locationId,
      writeFields,
    );
    return toViewWithCoverage(location);
  },

  async makeDefaultPickupLocation(userId: string, locationId: string): Promise<void> {
    const brandId = await requireBrandAccess(userId, BrandPermission.PICKUP_LOCATIONS_MANAGE);
    const location = await requireOwnedLocation(brandId, locationId);
    await assertCoveredWhileProductsListed(brandId, location);
    await prisma.$transaction(async (tx) => {
      await logisticsPickupLocationRepository.clearBrandDefault(tx, brandId);
      await logisticsPickupLocationRepository.markDefault(tx, locationId);
    });
  },

  async removePickupLocation(userId: string, locationId: string): Promise<void> {
    const brandId = await requireBrandAccess(userId, BrandPermission.PICKUP_LOCATIONS_MANAGE);
    const location = await requireOwnedLocation(brandId, locationId);
    const replacement = location.isDefault
      ? await chooseReplacementDefault(brandId, locationId)
      : null;
    await prisma.$transaction(async (tx) => {
      await logisticsPickupLocationRepository.deactivateLocation(tx, locationId);
      if (replacement) await logisticsPickupLocationRepository.markDefault(tx, replacement.id);
    });
  },
};

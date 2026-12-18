import { BrandPermission } from "#constants/enums/brand-permission.enum.js";
import { HTTP_STATUS } from "#constants/http.constants.js";
import { prisma } from "#db/prisma.js";
import { BrandActivityAction } from "#generated/prisma/enums.js";
import { hasBrandPermission, requireBrandAccess } from "#lib/brand-guard.utils.js";
import { toE164PhoneNumber } from "#lib/phone.utils.js";
import { isUniqueConstraintError } from "#lib/prisma.utils.js";
import { AppError } from "#middlewares/error-handler.js";
import { BRAND_ACTIVITY_TARGET_TYPE } from "#modules/brand-activity/brand-activity.constants.js";
import { brandActivityRepository } from "#modules/brand-activity/brand-activity.repository.js";
import type { BrandActor } from "#modules/brand-activity/brand-activity.types.js";
import {
  diffTrackedFields,
  hasChanges,
  toAddedField,
  toRemovedField,
} from "#modules/brand-activity/brand-activity.utils.js";
import { locationService } from "#modules/locations/location.service.js";
import type { SelectableLocation } from "#modules/locations/location.types.js";
import { productRepository } from "#modules/products/product.repository.js";
import type { DbClient } from "#types/db.types.js";

import { logisticsErrors } from "../logistics.errors.js";
import { logisticsLocationCoverage } from "../logistics.location-coverage.js";
import { PICKUP_LOCATION_ACTIVITY_FIELDS } from "./pickup-location.constants.js";
import { logisticsPickupLocationRepository } from "./pickup-location.repository.js";
import type { PickupLocationBody } from "./pickup-location.schemas.js";
import type { PickupLocationView } from "./pickup-location.types.js";
import { toPickupLocationActivityState, toPickupLocationView } from "./pickup-location.utils.js";

const MAX_PICKUP_LOCATIONS_PER_BRAND = 10;
const NO_LOCATIONS = 0;
const OLDEST_LOCATION_INDEX = 0;

const requireOwnedLocation = async (
  brandId: string,
  locationId: string,
  client: DbClient = prisma,
) => {
  const location = await logisticsPickupLocationRepository.findActiveForBrand(
    brandId,
    locationId,
    client,
  );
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

const pickupLocationTarget = (locationId: string) => ({
  type: BRAND_ACTIVITY_TARGET_TYPE.PICKUP_LOCATION,
  id: locationId,
});

const createLocationWithEntry = (
  actor: BrandActor,
  brandId: string,
  fields: ReturnType<typeof toLocationWriteFields>,
  isDefault: boolean,
) =>
  prisma.$transaction(async (tx) => {
    const location = await logisticsPickupLocationRepository.createLocation(
      tx,
      brandId,
      fields,
      isDefault,
    );
    await brandActivityRepository.insert(tx, {
      brandId,
      actor,
      action: BrandActivityAction.PICKUP_LOCATION_CREATED,
      target: pickupLocationTarget(location.id),
      changes: {
        label: toAddedField(location.label),
        city: toAddedField(location.city),
        address: toAddedField(location.address),
        isDefault: toAddedField(location.isDefault),
      },
    });
    return location;
  });

const createLocationAsDefaultWhenFirst = async (
  actor: BrandActor,
  brandId: string,
  fields: ReturnType<typeof toLocationWriteFields>,
) => {
  const isFirstLocation =
    (await logisticsPickupLocationRepository.countActiveForBrand(brandId)) === NO_LOCATIONS;
  try {
    return await createLocationWithEntry(actor, brandId, fields, isFirstLocation);
  } catch (error) {
    if (!isFirstLocation || !isUniqueConstraintError(error)) throw error;
    return createLocationWithEntry(actor, brandId, fields, false);
  }
};

export const logisticsPickupLocationService = {
  async listPickupLocations(actor: BrandActor): Promise<PickupLocationView[]> {
    const canManageLocations = await hasBrandPermission(
      actor,
      BrandPermission.PICKUP_LOCATIONS_MANAGE,
    );
    const brandId = await requireBrandAccess(
      actor,
      canManageLocations ? BrandPermission.PICKUP_LOCATIONS_MANAGE : BrandPermission.ORDERS_VIEW,
    );
    const locations = await logisticsPickupLocationRepository.listActiveForBrand(brandId);
    const coveredLocationIds = await findCoveredLocationIds(locations);
    return locations.map((location) =>
      toPickupLocationView(location, isSiteCovered(location, coveredLocationIds)),
    );
  },

  async createPickupLocation(
    actor: BrandActor,
    body: PickupLocationBody,
  ): Promise<PickupLocationView> {
    const brandId = await requireBrandAccess(actor, BrandPermission.PICKUP_LOCATIONS_MANAGE);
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
      actor,
      brandId,
      toLocationWriteFields(body, selectableLocation),
    );
    return toViewWithCoverage(location);
  },

  async updatePickupLocation(
    actor: BrandActor,
    locationId: string,
    body: PickupLocationBody,
  ): Promise<PickupLocationView> {
    const brandId = await requireBrandAccess(actor, BrandPermission.PICKUP_LOCATIONS_MANAGE);
    const selectableLocation = await locationService.findSelectableLocation(body.locationId);
    const writeFields = toLocationWriteFields(body, selectableLocation);
    const location = await prisma.$transaction(async (tx) => {
      const before = await requireOwnedLocation(brandId, locationId, tx);
      if (before.isDefault) await assertCoveredWhileProductsListed(brandId, writeFields);
      const after = await logisticsPickupLocationRepository.updateLocation(
        tx,
        locationId,
        writeFields,
      );
      const changes = diffTrackedFields(
        toPickupLocationActivityState(before),
        toPickupLocationActivityState(after),
        PICKUP_LOCATION_ACTIVITY_FIELDS,
      );
      if (hasChanges(changes)) {
        await brandActivityRepository.insert(tx, {
          brandId,
          actor,
          action: BrandActivityAction.PICKUP_LOCATION_UPDATED,
          target: pickupLocationTarget(locationId),
          changes,
        });
      }
      return after;
    });
    return toViewWithCoverage(location);
  },

  async makeDefaultPickupLocation(actor: BrandActor, locationId: string): Promise<void> {
    const brandId = await requireBrandAccess(actor, BrandPermission.PICKUP_LOCATIONS_MANAGE);
    const location = await requireOwnedLocation(brandId, locationId);
    await assertCoveredWhileProductsListed(brandId, location);
    await prisma.$transaction(async (tx) => {
      await logisticsPickupLocationRepository.clearBrandDefault(tx, brandId);
      await logisticsPickupLocationRepository.markDefault(tx, locationId);
      await brandActivityRepository.insert(tx, {
        brandId,
        actor,
        action: BrandActivityAction.PICKUP_LOCATION_MADE_DEFAULT,
        target: pickupLocationTarget(locationId),
        changes: { isDefault: { from: location.isDefault, to: true } },
      });
    });
  },

  async removePickupLocation(actor: BrandActor, locationId: string): Promise<void> {
    const brandId = await requireBrandAccess(actor, BrandPermission.PICKUP_LOCATIONS_MANAGE);
    const location = await requireOwnedLocation(brandId, locationId);
    const replacement = location.isDefault
      ? await chooseReplacementDefault(brandId, locationId)
      : null;
    await prisma.$transaction(async (tx) => {
      await logisticsPickupLocationRepository.deactivateLocation(tx, locationId);
      if (replacement) await logisticsPickupLocationRepository.markDefault(tx, replacement.id);
      await brandActivityRepository.insert(tx, {
        brandId,
        actor,
        action: BrandActivityAction.PICKUP_LOCATION_REMOVED,
        target: pickupLocationTarget(locationId),
        changes: {
          label: toRemovedField(location.label),
          ...(replacement ? { replacementDefaultLocationId: toAddedField(replacement.id) } : {}),
        },
      });
    });
  },
};

import { COUNTRY_SETTINGS, PLATFORM_DEFAULT_COUNTRY_CODE } from "#constants/country.constants.js";
import { HTTP_STATUS } from "#constants/http.constants.js";
import { prisma } from "#db/prisma.js";
import { normalizeCityName } from "#lib/city.utils.js";
import { buildCursorPage } from "#lib/pagination.utils.js";
import { isUniqueConstraintError, uniqueConstraintTargetIncludes } from "#lib/prisma.utils.js";
import { addWorkingDaysAsCalendarDate } from "#lib/working-days.utils.js";
import { AppError } from "#middlewares/error-handler.js";
import { locationService } from "#modules/locations/location.service.js";

import { deliveryZoneErrors } from "./delivery-zone.errors.js";
import { deliveryZoneRepository } from "./delivery-zone.repository.js";
import type {
  CreateDeliveryZoneBody,
  ListDeliveryZoneHistoryQuery,
  QuoteDeliveryQuery,
  UpdateDeliveryZoneBody,
} from "./delivery-zone.schemas.js";
import type {
  DeliveryEstimate,
  DeliveryQuote,
  DeliveryZoneCityMatch,
  DeliveryZoneFeeValues,
  DeliveryZoneHistoryView,
  DeliveryZoneLocationView,
  DeliveryZoneRecord,
  DeliveryZoneSnapshot,
  DeliveryZoneView,
} from "./delivery-zone.types.js";
import {
  calculateDeliveryCharges,
  pickZoneForLocationChain,
  toFeeValues,
  toSnapshot,
  toView,
} from "./delivery-zone.utils.js";

const NO_ZONES = 0;
const NO_LOCATIONS = 0;
const LOCATION_ID_COLUMN = "location_id";

const requireZone = async (id: string): Promise<DeliveryZoneRecord> => {
  const zone = await deliveryZoneRepository.findById(id);
  if (!zone) throw deliveryZoneErrors.zoneNotFound();
  return zone;
};

const requireDefaultZone = async (countryCode: string): Promise<DeliveryZoneRecord> => {
  const zone = await deliveryZoneRepository.findDefault(countryCode);
  if (!zone) {
    throw new AppError(
      "NO_DEFAULT_ZONE",
      "No default delivery zone is configured.",
      HTTP_STATUS.INTERNAL_SERVER_ERROR,
    );
  }
  return zone;
};

const findZoneForCity = async (
  city: string,
  countryCode: string,
): Promise<DeliveryZoneRecord | null> =>
  deliveryZoneRepository.findByCityNormalized(countryCode, normalizeCityName(city));

const resolveZoneForCity = async (
  city: string | null,
  countryCode: string,
): Promise<DeliveryZoneRecord> =>
  (city ? await findZoneForCity(city, countryCode) : null) ??
  (await requireDefaultZone(countryCode));

const resolveZoneForLocation = async (locationId: string): Promise<DeliveryZoneRecord> => {
  const { chainIds, countryCode } = await locationService.findPlacement(locationId);
  const assignments = await deliveryZoneRepository.findAssignmentsForLocations(chainIds);
  return pickZoneForLocationChain(chainIds, assignments) ?? (await requireDefaultZone(countryCode));
};

const toDeliveryEstimate = (zone: DeliveryZoneRecord, placedAt: Date): DeliveryEstimate | null => {
  const { minDeliveryDays, maxDeliveryDays, countryCode } = zone;
  const calendar = COUNTRY_SETTINGS[countryCode];
  if (minDeliveryDays === null || maxDeliveryDays === null || !calendar) return null;

  return {
    earliestDate: addWorkingDaysAsCalendarDate(placedAt, minDeliveryDays, calendar),
    latestDate: addWorkingDaysAsCalendarDate(placedAt, maxDeliveryDays, calendar),
  };
};

const loadLocationViewsById = async (
  zones: DeliveryZoneRecord[],
): Promise<Map<string, DeliveryZoneLocationView>> => {
  const locationIds = [
    ...new Set(zones.flatMap(({ locations }) => locations.map(({ locationId }) => locationId))),
  ];
  const descriptions = await locationService.describeMany(locationIds);
  return new Map(descriptions.map(({ id, level, label }) => [id, { id, level, label }]));
};

const toViews = async (zones: DeliveryZoneRecord[]): Promise<DeliveryZoneView[]> => {
  const locationViewsById = await loadLocationViewsById(zones);
  return zones.map((zone) => toView(zone, locationViewsById));
};

const toSingleView = async (zone: DeliveryZoneRecord): Promise<DeliveryZoneView> =>
  toView(zone, await loadLocationViewsById([zone]));

const assertLocationsCanBePriced = async (
  locationIds: string[],
  countryCode: string,
): Promise<void> => {
  if (locationIds.length === NO_LOCATIONS) return;
  const states = await locationService.findAssignmentStates(locationIds);
  const statesById = new Map(states.map((state) => [state.id, state]));
  const canEveryLocationBePriced = locationIds.every((locationId) => {
    const state = statesById.get(locationId);
    return state !== undefined && state.isActive && state.countryCode === countryCode;
  });
  if (!canEveryLocationBePriced) throw deliveryZoneErrors.locationNotPriceable();
};

const withAssignmentConflictHandling = async <T>(run: () => Promise<T>): Promise<T> => {
  try {
    return await run();
  } catch (error) {
    if (uniqueConstraintTargetIncludes(error, LOCATION_ID_COLUMN)) {
      throw deliveryZoneErrors.locationAlreadyPriced();
    }
    if (isUniqueConstraintError(error)) throw deliveryZoneErrors.cityAlreadyAssigned();
    throw error;
  }
};

export const deliveryZoneService = {
  async listPublic(): Promise<DeliveryZoneView[]> {
    return toViews(await deliveryZoneRepository.listAll());
  },

  async searchCities(
    query: string,
    limit: number,
    countryCode: string = PLATFORM_DEFAULT_COUNTRY_CODE,
  ): Promise<DeliveryZoneCityMatch[]> {
    const matches = await deliveryZoneRepository.searchCities(query, limit, countryCode);
    return matches.map((match) => ({
      city: match.city,
      zoneId: match.zone.id,
      zoneName: match.zone.name,
      isDefault: match.zone.isDefault,
      ...toFeeValues(match.zone),
    }));
  },

  findZoneForCity,

  async isCityListed(
    city: string,
    countryCode: string = PLATFORM_DEFAULT_COUNTRY_CODE,
  ): Promise<boolean> {
    return deliveryZoneRepository.isCityListed(countryCode, normalizeCityName(city));
  },

  async assertCityIsDeliverable(
    city: string,
    countryCode: string = PLATFORM_DEFAULT_COUNTRY_CODE,
  ): Promise<void> {
    if (!(await deliveryZoneService.isCityListed(city, countryCode))) {
      throw deliveryZoneErrors.cityNotDeliverable();
    }
  },

  async resolveZoneIdForCity(
    city: string | null,
    countryCode: string = PLATFORM_DEFAULT_COUNTRY_CODE,
  ): Promise<string> {
    return (await resolveZoneForCity(city, countryCode)).id;
  },

  async resolveFeeValuesForCity(
    city: string | null,
    countryCode: string = PLATFORM_DEFAULT_COUNTRY_CODE,
  ): Promise<DeliveryZoneFeeValues> {
    return toFeeValues(await resolveZoneForCity(city, countryCode));
  },

  async estimateDeliveryWindow(
    city: string | null,
    placedAt: Date,
    countryCode: string = PLATFORM_DEFAULT_COUNTRY_CODE,
  ): Promise<DeliveryEstimate | null> {
    const zone = await resolveZoneForCity(city, countryCode);
    return toDeliveryEstimate({ ...zone, countryCode }, placedAt);
  },

  resolveZoneForLocation,

  async resolveFeeValuesForLocation(locationId: string): Promise<DeliveryZoneFeeValues> {
    return toFeeValues(await resolveZoneForLocation(locationId));
  },

  async resolveFeeValuesForOptionalLocation(
    locationId: string | null,
  ): Promise<DeliveryZoneFeeValues> {
    if (locationId === null) {
      return toFeeValues(await requireDefaultZone(PLATFORM_DEFAULT_COUNTRY_CODE));
    }
    return toFeeValues(await resolveZoneForLocation(locationId));
  },

  async estimateDeliveryWindowForLocation(
    locationId: string,
    placedAt: Date,
  ): Promise<DeliveryEstimate | null> {
    return toDeliveryEstimate(await resolveZoneForLocation(locationId), placedAt);
  },

  async quoteForLocation({
    locationId,
    subtotal,
    paymentMethod,
  }: QuoteDeliveryQuery): Promise<DeliveryQuote> {
    const zone = await resolveZoneForLocation(locationId);
    const { deliveryFee, codFee } = calculateDeliveryCharges({
      feeValues: toFeeValues(zone),
      subtotal,
      paymentMethod: paymentMethod ?? null,
      waivesDeliveryFeeOnEmptySubtotal: false,
    });
    const estimate = toDeliveryEstimate(zone, new Date());
    return {
      zoneId: zone.id,
      zoneName: zone.name,
      deliveryFee,
      codHandlingFee: codFee,
      freeDeliveryThreshold: zone.freeDeliveryThreshold,
      estimatedDelivery: estimate ? { from: estimate.earliestDate, by: estimate.latestDate } : null,
    };
  },

  async createZone(input: CreateDeliveryZoneBody): Promise<DeliveryZoneView> {
    return withAssignmentConflictHandling(async () => {
      await assertLocationsCanBePriced(input.locationIds, input.countryCode);
      const isFirstZoneInCountry =
        (await deliveryZoneRepository.countForCountry(input.countryCode)) === NO_ZONES;
      const zone = await deliveryZoneRepository.create(prisma, {
        ...input,
        isDefault: isFirstZoneInCountry,
      });
      return toSingleView(zone);
    });
  },

  async updateZone(
    id: string,
    adminUserId: string,
    input: UpdateDeliveryZoneBody,
  ): Promise<DeliveryZoneView> {
    return withAssignmentConflictHandling(async () => {
      const current = await requireZone(id);
      await assertLocationsCanBePriced(input.locationIds ?? [], current.countryCode);

      const updated = await prisma.$transaction(async (tx) => {
        const zone = await deliveryZoneRepository.update(tx, id, input);
        await deliveryZoneRepository.recordHistory(tx, {
          zoneId: id,
          changedById: adminUserId,
          oldValues: toSnapshot(current),
          newValues: toSnapshot(zone),
        });
        return zone;
      });

      return toSingleView(updated);
    });
  },

  async setDefaultZone(zoneId: string, adminUserId: string): Promise<DeliveryZoneView> {
    const target = await requireZone(zoneId);
    if (target.isDefault) return toSingleView(target);

    const previousDefault = await deliveryZoneRepository.findDefault(target.countryCode);

    const updated = await prisma.$transaction(async (tx) => {
      await deliveryZoneRepository.setDefault(tx, zoneId, target.countryCode);

      if (previousDefault) {
        const previousSnapshot = toSnapshot(previousDefault);
        await deliveryZoneRepository.recordHistory(tx, {
          zoneId: previousDefault.id,
          changedById: adminUserId,
          oldValues: previousSnapshot,
          newValues: { ...previousSnapshot, isDefault: false } satisfies DeliveryZoneSnapshot,
        });
      }

      const zone = await deliveryZoneRepository.findById(zoneId, tx);
      if (!zone) {
        throw deliveryZoneErrors.zoneNotFound();
      }

      await deliveryZoneRepository.recordHistory(tx, {
        zoneId: zone.id,
        changedById: adminUserId,
        oldValues: toSnapshot(target),
        newValues: toSnapshot(zone),
      });

      return zone;
    });

    return toSingleView(updated);
  },

  async deleteZone(id: string): Promise<void> {
    const zone = await requireZone(id);
    if (zone.isDefault) {
      throw new AppError(
        "DEFAULT_ZONE_UNDELETABLE",
        "The default zone can't be deleted. Set another zone as default first.",
        HTTP_STATUS.CONFLICT,
      );
    }
    await deliveryZoneRepository.delete(id);
  },

  async listHistory(
    query: ListDeliveryZoneHistoryQuery,
  ): Promise<{ items: DeliveryZoneHistoryView[]; nextCursor: string | null }> {
    const rows = await deliveryZoneRepository.listHistory(query);
    const { items: pagedRows, nextCursor } = buildCursorPage(rows, query.limit, (row) => row.id);

    return {
      items: pagedRows.map((row) => ({
        id: row.id,
        zoneName: row.zone.name,
        changedByName: row.changedBy.name,
        oldValues: row.oldValues as DeliveryZoneSnapshot,
        newValues: row.newValues as DeliveryZoneSnapshot,
        createdAt: row.createdAt.toISOString(),
      })),
      nextCursor,
    };
  },
};

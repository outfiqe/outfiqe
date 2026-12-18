import { LocationLevel } from "#generated/prisma/enums.js";
import { isUniqueConstraintError } from "#lib/prisma.utils.js";

import { AREA_PARENT_LEVELS, SELECTABLE_LOCATION_LEVELS } from "./location.constants.js";
import { locationErrors } from "./location.errors.js";
import { locationRepository } from "./location.repository.js";
import type {
  CreateAreaBody,
  ListCitiesQuery,
  ListLocationsQuery,
  SearchLocationsQuery,
  SearchManagedLocationsQuery,
  UpdateLocationBody,
} from "./location.schemas.js";
import type {
  DescribedSelectableLocation,
  LocationAssignmentState,
  LocationChildView,
  LocationCityView,
  LocationDescription,
  LocationNodeRecord,
  LocationPathEntry,
  LocationPlacement,
  LocationView,
  SelectableLocation,
} from "./location.types.js";
import {
  normalizeLocationName,
  toLocationChain,
  toLocationChildView,
  toLocationCityView,
  toLocationView,
} from "./location.utils.js";

const NO_LISTED_CHILDREN = 0;
const NO_ANCESTORS = 0;
const NO_LOCATIONS = 0;
const ROOT_IS_DELIVERABLE = true;

const loadPathEntriesById = async (
  nodes: LocationNodeRecord[],
): Promise<Map<string, LocationPathEntry>> => {
  const ancestorIds = [
    ...new Set(nodes.flatMap(({ ancestorIds: nodeAncestorIds }) => nodeAncestorIds)),
  ];
  if (ancestorIds.length === NO_ANCESTORS) return new Map();
  const pathEntries = await locationRepository.findPathEntries(ancestorIds);
  return new Map(pathEntries.map((pathEntry) => [pathEntry.id, pathEntry]));
};

const toViews = async (nodes: LocationNodeRecord[]): Promise<LocationView[]> => {
  const pathEntriesById = await loadPathEntriesById(nodes);
  return nodes.map((node) => toLocationView(node, pathEntriesById));
};

const toSingleView = async (node: LocationNodeRecord): Promise<LocationView> =>
  toLocationView(node, await loadPathEntriesById([node]));

const requireLocation = async (locationId: string) => {
  const location = await locationRepository.findById(locationId);
  if (!location) throw locationErrors.notFound();
  return location;
};

const withNameConflictHandling = async <T>(run: () => Promise<T>): Promise<T> => {
  try {
    return await run();
  } catch (error) {
    if (isUniqueConstraintError(error)) throw locationErrors.nameTaken();
    throw error;
  }
};

export const locationService = {
  async search({ q, limit, countryCode }: SearchLocationsQuery): Promise<LocationView[]> {
    const matches = await locationRepository.searchSelectable(
      normalizeLocationName(q),
      limit,
      countryCode,
      { includeInactive: false },
    );
    return toViews(matches);
  },

  async searchIncludingInactive({
    q,
    limit,
    countryCode,
    provinceId,
  }: SearchManagedLocationsQuery): Promise<LocationView[]> {
    const matches = await locationRepository.searchSelectable(
      normalizeLocationName(q),
      limit,
      countryCode,
      { includeInactive: true, provinceId },
    );
    return toViews(matches);
  },

  async listChildren(
    { parentId, countryCode }: ListLocationsQuery,
    scope: { includeInactive: boolean } = { includeInactive: false },
  ): Promise<LocationChildView[]> {
    const [children, isParentDeliverable] = await Promise.all([
      locationRepository.listChildren(parentId ?? null, countryCode, scope),
      parentId === undefined ? ROOT_IS_DELIVERABLE : locationService.isDeliverable(parentId),
    ]);
    return children.map((child) =>
      toLocationChildView(child, child.listedChildCount > NO_LISTED_CHILDREN, isParentDeliverable),
    );
  },

  async listCities({ provinceId, countryCode }: ListCitiesQuery): Promise<LocationCityView[]> {
    const cities = await locationRepository.listCitiesInProvince(provinceId, countryCode);
    return cities.map(toLocationCityView);
  },

  async isDeliverable(locationId: string): Promise<boolean> {
    const deliverabilityById = await locationRepository.findDeliverability([locationId]);
    return deliverabilityById.get(locationId) ?? false;
  },

  async getById(locationId: string): Promise<LocationView> {
    const location = await requireLocation(locationId);
    return toSingleView(location);
  },

  async findChain(locationId: string): Promise<string[]> {
    const { chainIds } = await locationService.findPlacement(locationId);
    return chainIds;
  },

  async findChains(locationIds: string[]): Promise<Map<string, string[]>> {
    if (locationIds.length === NO_LOCATIONS) return new Map();
    const nodes = await locationRepository.findNodesByIds(locationIds);
    return new Map(nodes.map(({ id, ancestorIds }) => [id, toLocationChain(id, ancestorIds)]));
  },

  async findPlacement(locationId: string): Promise<LocationPlacement> {
    const { id, ancestorIds, countryCode } = await requireLocation(locationId);
    return { chainIds: toLocationChain(id, ancestorIds), countryCode };
  },

  async findSelectableLocation(locationId: string): Promise<SelectableLocation> {
    const location = await locationRepository.findById(locationId);
    const isSelectable =
      location !== null && location.isActive && SELECTABLE_LOCATION_LEVELS.includes(location.level);
    if (!isSelectable) throw locationErrors.notSelectable();
    const { label } = await toSingleView(location);
    return { locationId: location.id, label, countryCode: location.countryCode };
  },

  async describeSelectableLocation(locationId: string): Promise<DescribedSelectableLocation> {
    const selectableLocation = await locationService.findSelectableLocation(locationId);
    const isDeliverable = await locationService.isDeliverable(selectableLocation.locationId);
    return { ...selectableLocation, isDeliverable };
  },

  async resolveSelectableLocation(locationId: string): Promise<SelectableLocation> {
    const { isDeliverable, ...selectableLocation } =
      await locationService.describeSelectableLocation(locationId);
    if (!isDeliverable) throw locationErrors.notDeliverable(selectableLocation.label);
    return selectableLocation;
  },

  async findAssignmentStates(locationIds: string[]): Promise<LocationAssignmentState[]> {
    return locationRepository.findAssignmentStatesByIds(locationIds);
  },

  async describeMany(locationIds: string[]): Promise<LocationDescription[]> {
    if (locationIds.length === NO_LOCATIONS) return [];
    const views = await toViews(await locationRepository.findNodesByIds(locationIds));
    return views.map(({ id, level, label, path }) => ({ id, level, label, path }));
  },

  async describe(locationId: string): Promise<LocationDescription> {
    const { id, level, label, path } = await locationService.getById(locationId);
    return { id, level, label, path };
  },

  async createArea({ parentId, name }: CreateAreaBody): Promise<LocationView> {
    const parent = await requireLocation(parentId);
    if (!parent.isActive || !AREA_PARENT_LEVELS.includes(parent.level)) {
      throw locationErrors.invalidAreaParent();
    }

    const area = await withNameConflictHandling(() =>
      locationRepository.createArea({
        countryCode: parent.countryCode,
        parentId: parent.id,
        ancestorIds: [...parent.ancestorIds, parent.id],
        name,
        nameNormalized: normalizeLocationName(name),
        level: LocationLevel.AREA,
      }),
    );
    return toSingleView(area);
  },

  async updateLocation(
    locationId: string,
    { name, isActive, isDeliveryEnabled }: UpdateLocationBody,
  ): Promise<LocationView> {
    const location = await requireLocation(locationId);
    const isSeededLocation = location.sourceCode !== null;
    if (name !== undefined && isSeededLocation) throw locationErrors.seededReadOnly();

    const updated = await withNameConflictHandling(() =>
      locationRepository.update(locationId, {
        ...(name !== undefined
          ? { name, shortName: name, nameNormalized: normalizeLocationName(name) }
          : {}),
        ...(isActive !== undefined ? { isActive } : {}),
        ...(isDeliveryEnabled !== undefined ? { isDeliveryEnabled } : {}),
      }),
    );
    return toSingleView(updated);
  },
};

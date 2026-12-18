import { type LocalLevelCategory, LocationLevel } from "#generated/prisma/enums.js";

import { CATEGORY_NAME_SUFFIXES, LABEL_SEPARATOR } from "./location.constants.js";
import type {
  LocationChildView,
  LocationCityRecord,
  LocationCityView,
  LocationNodeRecord,
  LocationPathEntry,
  LocationView,
} from "./location.types.js";

const STRING_START_INDEX = 0;

export const toShortName = (name: string, category: LocalLevelCategory | null): string => {
  if (category === null) return name;
  const suffix = CATEGORY_NAME_SUFFIXES[category];
  return name.endsWith(suffix) ? name.slice(STRING_START_INDEX, name.length - suffix.length) : name;
};

export const normalizeLocationName = (name: string): string => name.trim().toLowerCase();

export const toLocationLabel = (shortName: string, ancestors: LocationPathEntry[]): string => {
  const district = ancestors.find((ancestor) => ancestor.level === LocationLevel.DISTRICT);
  const isNamedLikeItsDistrict = district?.shortName === shortName;
  if (!district || isNamedLikeItsDistrict) return shortName;
  return `${shortName}${LABEL_SEPARATOR}${district.shortName}`;
};

export const toLocationChain = (locationId: string, ancestorIds: string[]): string[] => [
  locationId,
  ...[...ancestorIds].reverse(),
];

export const pickNearestAssignment = <Assignment>(
  chainIds: string[],
  assignmentsByLocationId: Map<string, Assignment>,
): Assignment | null => {
  for (const locationId of chainIds) {
    const assignment = assignmentsByLocationId.get(locationId);
    if (assignment !== undefined) return assignment;
  }
  return null;
};

export const toAncestorPath = (
  ancestorIds: string[],
  pathEntriesById: Map<string, LocationPathEntry>,
): LocationPathEntry[] =>
  ancestorIds.flatMap((ancestorId) => {
    const pathEntry = pathEntriesById.get(ancestorId);
    return pathEntry ? [pathEntry] : [];
  });

export const toLocationView = (
  node: LocationNodeRecord,
  pathEntriesById: Map<string, LocationPathEntry>,
): LocationView => {
  const path = toAncestorPath(node.ancestorIds, pathEntriesById);
  return {
    id: node.id,
    level: node.level,
    name: node.name,
    shortName: node.shortName,
    nameNe: node.nameNe,
    label: toLocationLabel(node.shortName, path),
    path,
  };
};

export const toLocationCityView = (city: LocationCityRecord): LocationCityView => {
  const districtPath: LocationPathEntry[] =
    city.districtId !== null && city.districtName !== null
      ? [{ id: city.districtId, level: LocationLevel.DISTRICT, shortName: city.districtName }]
      : [];
  return {
    id: city.id,
    name: city.name,
    shortName: city.shortName,
    label: toLocationLabel(city.shortName, districtPath),
    districtName: city.districtName,
    isDeliverable: city.isDeliverable,
  };
};

export const toLocationChildView = (
  node: Omit<LocationNodeRecord, "ancestorIds"> & {
    isActive: boolean;
    isDeliveryEnabled: boolean;
  },
  hasChildren: boolean,
  isParentDeliverable: boolean,
): LocationChildView => ({
  id: node.id,
  level: node.level,
  name: node.name,
  shortName: node.shortName,
  nameNe: node.nameNe,
  hasChildren,
  isActive: node.isActive,
  isDeliveryEnabled: node.isDeliveryEnabled,
  isDeliverable: isParentDeliverable && node.isDeliveryEnabled,
});

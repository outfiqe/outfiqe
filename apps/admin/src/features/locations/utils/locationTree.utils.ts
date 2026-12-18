import {
  LocationLevel,
  type LocationLevelValue,
  type SelectedLocation,
} from "../api/locationsSchemas";

const LABEL_SEPARATOR = ", ";

type LocationLabelSource = { level: LocationLevelValue; shortName: string };

export const isLocationSelected = (
  selectedLocations: SelectedLocation[],
  locationId: string,
): boolean => selectedLocations.some(({ id }) => id === locationId);

export const addLocationSelection = (
  selectedLocations: SelectedLocation[],
  location: SelectedLocation,
): SelectedLocation[] =>
  isLocationSelected(selectedLocations, location.id)
    ? selectedLocations
    : [...selectedLocations, location];

export const removeLocationSelection = (
  selectedLocations: SelectedLocation[],
  locationId: string,
): SelectedLocation[] => selectedLocations.filter(({ id }) => id !== locationId);

export const buildLocationLabel = (
  location: LocationLabelSource,
  ancestors: LocationLabelSource[],
): string => {
  const district = ancestors.find((ancestor) => ancestor.level === LocationLevel.DISTRICT);
  const isDistrictOrAbove =
    location.level === LocationLevel.PROVINCE || location.level === LocationLevel.DISTRICT;
  const isNamedLikeItsDistrict = district?.shortName === location.shortName;
  if (isDistrictOrAbove || !district || isNamedLikeItsDistrict) return location.shortName;
  return `${location.shortName}${LABEL_SEPARATOR}${district.shortName}`;
};

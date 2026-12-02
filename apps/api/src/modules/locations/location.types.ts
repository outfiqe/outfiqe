import type { LocationLevel } from "#generated/prisma/enums.js";

export type LocationPathEntry = {
  id: string;
  level: LocationLevel;
  shortName: string;
};

export type LocationView = {
  id: string;
  level: LocationLevel;
  name: string;
  shortName: string;
  nameNe: string | null;
  label: string;
  path: LocationPathEntry[];
};

export type LocationChildView = {
  id: string;
  level: LocationLevel;
  name: string;
  shortName: string;
  nameNe: string | null;
  hasChildren: boolean;
  isActive: boolean;
  isDeliveryEnabled: boolean;
  isDeliverable: boolean;
};

export type LocationCityRecord = {
  id: string;
  name: string;
  shortName: string;
  nameNe: string | null;
  districtId: string | null;
  districtName: string | null;
  isDeliverable: boolean;
};

export type LocationCityView = {
  id: string;
  name: string;
  shortName: string;
  label: string;
  districtName: string | null;
  isDeliverable: boolean;
};

export type LocationDescription = {
  id: string;
  level: LocationLevel;
  label: string;
  path: LocationPathEntry[];
};

export type LocationNodeRecord = {
  id: string;
  level: LocationLevel;
  name: string;
  shortName: string;
  nameNe: string | null;
  ancestorIds: string[];
};

export type LocationPlacement = {
  chainIds: string[];
  countryCode: string;
};

export type LocationAssignmentState = {
  id: string;
  isActive: boolean;
  countryCode: string;
};

export type SelectableLocation = {
  locationId: string;
  label: string;
  countryCode: string;
};

export type DescribedSelectableLocation = SelectableLocation & {
  isDeliverable: boolean;
};

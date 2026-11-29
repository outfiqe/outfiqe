import { LocalLevelCategory, LocationLevel } from "#generated/prisma/enums.js";

export const CATEGORY_NAME_SUFFIXES: Record<LocalLevelCategory, string> = {
  [LocalLevelCategory.METROPOLITAN_CITY]: " Metropolitan City",
  [LocalLevelCategory.SUB_METROPOLITAN_CITY]: " Sub-Metropolitan City",
  [LocalLevelCategory.MUNICIPALITY]: " Municipality",
  [LocalLevelCategory.RURAL_MUNICIPALITY]: " Rural Municipality",
};

export const SELECTABLE_LOCATION_LEVELS: LocationLevel[] = [
  LocationLevel.MUNICIPALITY,
  LocationLevel.AREA,
];

export const AREA_PARENT_LEVELS: LocationLevel[] = [LocationLevel.MUNICIPALITY, LocationLevel.AREA];

export const LABEL_SEPARATOR = ", ";

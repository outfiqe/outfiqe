import type { LocationLevelValue } from "../api/locationsSchemas";
import { LocationLevel } from "../api/locationsSchemas";

const AREA_PARENT_LEVELS: LocationLevelValue[] = [LocationLevel.MUNICIPALITY, LocationLevel.AREA];

export const canHoldAreas = (level: LocationLevelValue): boolean =>
  AREA_PARENT_LEVELS.includes(level);

export const isStaffAddedArea = (level: LocationLevelValue): boolean =>
  level === LocationLevel.AREA;

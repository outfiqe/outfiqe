import {
  type LocationChild,
  LocationLevel,
  type LocationLevelValue,
} from "../api/locationsSchemas";
import {
  DELIVERY_BLOCKED_FALLBACK_PLACE,
  DELIVERY_OFF_LABEL,
  DELIVERY_ON_LABEL,
} from "../constants/locationMessages";

const DELIVERY_SWITCH_LEVELS: LocationLevelValue[] = [
  LocationLevel.PROVINCE,
  LocationLevel.DISTRICT,
  LocationLevel.MUNICIPALITY,
];

export const hasDeliverySwitch = (level: LocationLevelValue): boolean =>
  DELIVERY_SWITCH_LEVELS.includes(level);

export const findDeliveryBlockingAncestor = (trail: LocationChild[]): LocationChild | null =>
  trail.find((ancestor) => !ancestor.isDeliveryEnabled) ?? null;

export const describeDeliveryState = (
  place: LocationChild,
  blockingAncestor: LocationChild | null,
): string => {
  if (!place.isDeliveryEnabled) return DELIVERY_OFF_LABEL;
  if (place.isDeliverable) return DELIVERY_ON_LABEL;
  return `Off because ${blockingAncestor?.shortName ?? DELIVERY_BLOCKED_FALLBACK_PLACE} is off`;
};

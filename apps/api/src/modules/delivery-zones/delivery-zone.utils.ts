import { PaymentMethod } from "#generated/prisma/enums.js";
import { pickNearestAssignment } from "#modules/locations/location.utils.js";

import type {
  DeliveryChargeInput,
  DeliveryCharges,
  DeliveryZoneDeliveryDays,
  DeliveryZoneFeeValues,
  DeliveryZoneLocationView,
  DeliveryZoneRecord,
  DeliveryZoneSnapshot,
  DeliveryZoneView,
} from "./delivery-zone.types.js";

const NO_FEE = 0;
const EMPTY_SUBTOTAL = 0;

export const toFeeValues = (record: DeliveryZoneFeeValues): DeliveryZoneFeeValues => ({
  standardDeliveryFee: record.standardDeliveryFee,
  freeDeliveryThreshold: record.freeDeliveryThreshold,
  codHandlingFee: record.codHandlingFee,
});

export const toDeliveryDays = (record: DeliveryZoneDeliveryDays): DeliveryZoneDeliveryDays => ({
  minDeliveryDays: record.minDeliveryDays,
  maxDeliveryDays: record.maxDeliveryDays,
});

export const calculateDeliveryCharges = ({
  feeValues,
  subtotal,
  paymentMethod,
  waivesDeliveryFeeOnEmptySubtotal,
}: DeliveryChargeInput): DeliveryCharges => {
  const isDeliveryFree =
    subtotal >= feeValues.freeDeliveryThreshold ||
    (waivesDeliveryFeeOnEmptySubtotal && subtotal === EMPTY_SUBTOTAL);
  return {
    deliveryFee: isDeliveryFree ? NO_FEE : feeValues.standardDeliveryFee,
    codFee: paymentMethod === PaymentMethod.COD ? feeValues.codHandlingFee : NO_FEE,
  };
};

export const pickZoneForLocationChain = <Zone>(
  chainIds: string[],
  assignments: { locationId: string; zone: Zone }[],
): Zone | null =>
  pickNearestAssignment(
    chainIds,
    new Map(assignments.map(({ locationId, zone }) => [locationId, zone])),
  );

const toLocationViews = (
  record: DeliveryZoneRecord,
  locationViewsById: Map<string, DeliveryZoneLocationView>,
): DeliveryZoneLocationView[] =>
  record.locations
    .flatMap(({ locationId }) => {
      const locationView = locationViewsById.get(locationId);
      return locationView ? [locationView] : [];
    })
    .sort((first, second) => first.label.localeCompare(second.label));

export const toView = (
  record: DeliveryZoneRecord,
  locationViewsById: Map<string, DeliveryZoneLocationView>,
): DeliveryZoneView => ({
  id: record.id,
  name: record.name,
  countryCode: record.countryCode,
  isDefault: record.isDefault,
  cities: record.cities.map((city) => city.city),
  locations: toLocationViews(record, locationViewsById),
  ...toFeeValues(record),
  ...toDeliveryDays(record),
  updatedAt: record.updatedAt.toISOString(),
});

export const toSnapshot = (record: DeliveryZoneRecord): DeliveryZoneSnapshot => ({
  name: record.name,
  isDefault: record.isDefault,
  cities: record.cities.map((city) => city.city),
  locationIds: record.locations.map(({ locationId }) => locationId).sort(),
  ...toFeeValues(record),
  ...toDeliveryDays(record),
});

import type { LocationLevel, PaymentMethod } from "#generated/prisma/enums.js";

export type DeliveryZoneFeeValues = {
  standardDeliveryFee: number;
  freeDeliveryThreshold: number;
  codHandlingFee: number;
};

export type DeliveryZoneDeliveryDays = {
  minDeliveryDays: number | null;
  maxDeliveryDays: number | null;
};

export type DeliveryZoneCityRecord = {
  id: string;
  city: string;
  cityNormalized: string;
};

export type DeliveryZoneLocationRecord = {
  locationId: string;
};

export type DeliveryZoneLocationView = {
  id: string;
  level: LocationLevel;
  label: string;
};

export type DeliveryZoneRecord = DeliveryZoneFeeValues &
  DeliveryZoneDeliveryDays & {
    id: string;
    name: string;
    countryCode: string;
    isDefault: boolean;
    cities: DeliveryZoneCityRecord[];
    locations: DeliveryZoneLocationRecord[];
    updatedAt: Date;
  };

export type DeliveryZoneView = DeliveryZoneFeeValues &
  DeliveryZoneDeliveryDays & {
    id: string;
    name: string;
    countryCode: string;
    isDefault: boolean;
    cities: string[];
    locations: DeliveryZoneLocationView[];
    updatedAt: string;
  };

export type DeliveryZoneSnapshot = DeliveryZoneFeeValues &
  Partial<DeliveryZoneDeliveryDays> & {
    name: string;
    isDefault: boolean;
    cities: string[];
    locationIds?: string[];
  };

export type DeliveryZoneHistoryView = {
  id: string;
  zoneName: string;
  changedByName: string;
  oldValues: DeliveryZoneSnapshot;
  newValues: DeliveryZoneSnapshot;
  createdAt: string;
};

export type DeliveryZoneCityMatch = DeliveryZoneFeeValues & {
  city: string;
  zoneId: string;
  zoneName: string;
  isDefault: boolean;
};

export type DeliveryEstimate = {
  earliestDate: string;
  latestDate: string;
};

export type DeliveryQuote = {
  zoneId: string;
  zoneName: string;
  deliveryFee: number;
  codHandlingFee: number;
  freeDeliveryThreshold: number;
  estimatedDelivery: { from: string; by: string } | null;
};

export type DeliveryChargeInput = {
  feeValues: DeliveryZoneFeeValues;
  subtotal: number;
  paymentMethod: PaymentMethod | null;
  waivesDeliveryFeeOnEmptySubtotal: boolean;
};

export type DeliveryCharges = {
  deliveryFee: number;
  codFee: number;
};

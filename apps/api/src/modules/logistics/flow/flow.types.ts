import type { FulfilmentMode } from "#generated/prisma/enums.js";

export type FulfilmentAssignment = {
  brandId: string;
  fulfilmentMode: FulfilmentMode;
  hubId: string | null;
  pickupLocationId: string | null;
};

export type ResolveDeliveryCoverageInput = {
  brandIds: readonly string[];
  deliveryCity: string;
  countryCode: string;
};

export type ResolveBrandDeliveryCoverageInput = {
  brandIds: readonly string[];
  deliveryLocationId: string;
};

export type BrandPickupPoint = {
  pickupLocationId: string;
  locationId: string;
};

export type ResolveLocationDeliveryCoverageInput = {
  brandIds: readonly string[];
  pickupPointsByBrand: ReadonlyMap<string, BrandPickupPoint>;
  deliveryLocationId: string;
};

export type UndeliverableBrand = { brandId: string; isDeliverable: false };

export type DeliverableBrand = {
  brandId: string;
  isDeliverable: true;
  hubId: string;
  pickupLocationId: string;
  canCollectCash: boolean;
};

export type BrandDeliveryCoverage = UndeliverableBrand | DeliverableBrand;

export type DeliveryPartnerHubs = {
  hubIdsDelivering: ReadonlySet<string>;
  hubIdsCollectingCash: ReadonlySet<string>;
};

import { FulfilmentMode } from "#generated/prisma/enums.js";

import {
  type DefaultPickupLocation,
  logisticsPickupCoverage,
} from "../logistics.pickup-coverage.js";
import type {
  BrandDeliveryCoverage,
  BrandPickupPoint,
  DeliverableBrand,
  DeliveryPartnerHubs,
  FulfilmentAssignment,
} from "./flow.types.js";

type BrandPickupHub = {
  brandId: string;
  pickupLocationId: string | undefined;
  hubId: string | undefined;
};

const toBrandDeliveryCoverage = (
  { brandId, pickupLocationId, hubId }: BrandPickupHub,
  { hubIdsDelivering, hubIdsCollectingCash }: DeliveryPartnerHubs,
): BrandDeliveryCoverage => {
  if (!pickupLocationId || !hubId || !hubIdsDelivering.has(hubId)) {
    return { brandId, isDeliverable: false };
  }

  return {
    brandId,
    isDeliverable: true,
    hubId,
    pickupLocationId,
    canCollectCash: hubIdsCollectingCash.has(hubId),
  };
};

export const buildBrandDeliveryCoverage = (
  brandIds: readonly string[],
  defaultLocations: readonly DefaultPickupLocation[],
  hubIdByCoverageKey: ReadonlyMap<string, string>,
  partnerHubs: DeliveryPartnerHubs,
): BrandDeliveryCoverage[] => {
  const locationByBrandId = new Map(
    defaultLocations.map((location) => [location.brandId, location]),
  );

  return brandIds.map((brandId) => {
    const location = locationByBrandId.get(brandId);
    const hubId = location
      ? hubIdByCoverageKey.get(logisticsPickupCoverage.toCoverageKey(location))
      : undefined;
    return toBrandDeliveryCoverage({ brandId, pickupLocationId: location?.id, hubId }, partnerHubs);
  });
};

export const buildBrandDeliveryCoverageForLocations = (
  brandIds: readonly string[],
  pickupPointsByBrand: ReadonlyMap<string, BrandPickupPoint>,
  hubIdByLocationId: ReadonlyMap<string, string>,
  partnerHubs: DeliveryPartnerHubs,
): BrandDeliveryCoverage[] =>
  brandIds.map((brandId) => {
    const pickupPoint = pickupPointsByBrand.get(brandId);
    const hubId = pickupPoint ? hubIdByLocationId.get(pickupPoint.locationId) : undefined;
    return toBrandDeliveryCoverage(
      { brandId, pickupLocationId: pickupPoint?.pickupLocationId, hubId },
      partnerHubs,
    );
  });

export const isDeliverableBrand = (coverage: BrandDeliveryCoverage): coverage is DeliverableBrand =>
  coverage.isDeliverable;

export const toHubFulfilmentAssignment = ({
  brandId,
  hubId,
  pickupLocationId,
}: DeliverableBrand): FulfilmentAssignment => ({
  brandId,
  fulfilmentMode: FulfilmentMode.OUTFIQE_LOGISTICS,
  hubId,
  pickupLocationId,
});

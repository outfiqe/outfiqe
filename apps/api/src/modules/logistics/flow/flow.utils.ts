import { FulfilmentMode } from "#generated/prisma/enums.js";

import {
  type DefaultPickupLocation,
  logisticsPickupCoverage,
} from "../logistics.pickup-coverage.js";
import type {
  BrandDeliveryCoverage,
  DeliverableBrand,
  DeliveryPartnerHubs,
  FulfilmentAssignment,
} from "./flow.types.js";

export const buildBrandDeliveryCoverage = (
  brandIds: readonly string[],
  defaultLocations: readonly DefaultPickupLocation[],
  hubIdByCoverageKey: ReadonlyMap<string, string>,
  { hubIdsDelivering, hubIdsCollectingCash }: DeliveryPartnerHubs,
): BrandDeliveryCoverage[] => {
  const locationByBrandId = new Map(
    defaultLocations.map((location) => [location.brandId, location]),
  );

  return brandIds.map((brandId) => {
    const location = locationByBrandId.get(brandId);
    const hubId = location
      ? hubIdByCoverageKey.get(logisticsPickupCoverage.toCoverageKey(location))
      : undefined;
    if (!location || !hubId || !hubIdsDelivering.has(hubId)) {
      return { brandId, isDeliverable: false };
    }

    return {
      brandId,
      isDeliverable: true,
      hubId,
      pickupLocationId: location.id,
      canCollectCash: hubIdsCollectingCash.has(hubId),
    };
  });
};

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

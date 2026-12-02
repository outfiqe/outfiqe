import { FulfilmentMode } from "#generated/prisma/enums.js";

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

import { deliveryZoneService } from "#modules/delivery-zones/delivery-zone.service.js";

import { logisticsLocationCoverage } from "../logistics.location-coverage.js";
import { logisticsPickupCoverage } from "../logistics.pickup-coverage.js";
import type {
  BrandDeliveryCoverage,
  ResolveBrandDeliveryCoverageInput,
  ResolveDeliveryCoverageInput,
  ResolveLocationDeliveryCoverageInput,
} from "./flow.types.js";
import {
  buildBrandDeliveryCoverage,
  buildBrandDeliveryCoverageForLocations,
} from "./flow.utils.js";

export const logisticsFlowService = {
  async resolveDeliveryCoverage({
    brandIds,
    deliveryCity,
    countryCode,
  }: ResolveDeliveryCoverageInput): Promise<BrandDeliveryCoverage[]> {
    const defaultLocations = await logisticsPickupCoverage.listDefaultLocationsForBrands(brandIds);
    const hubIdByCoverageKey =
      await logisticsPickupCoverage.findHubIdsByCoverageKey(defaultLocations);
    const deliveryZoneId = await deliveryZoneService.resolveZoneIdForCity(
      deliveryCity,
      countryCode,
    );
    const hubIds = [...new Set(hubIdByCoverageKey.values())];
    const [hubIdsDelivering, hubIdsCollectingCash] = await Promise.all([
      logisticsPickupCoverage.findHubIdsWithDeliveryPartner({
        hubIds,
        deliveryZoneId,
        requiresCashOnDelivery: false,
      }),
      logisticsPickupCoverage.findHubIdsWithDeliveryPartner({
        hubIds,
        deliveryZoneId,
        requiresCashOnDelivery: true,
      }),
    ]);
    return buildBrandDeliveryCoverage(brandIds, defaultLocations, hubIdByCoverageKey, {
      hubIdsDelivering,
      hubIdsCollectingCash,
    });
  },

  async resolveDeliveryCoverageForBrands({
    brandIds,
    deliveryLocationId,
  }: ResolveBrandDeliveryCoverageInput): Promise<BrandDeliveryCoverage[]> {
    const pickupPointsByBrand =
      await logisticsLocationCoverage.findDefaultPickupPointsByBrand(brandIds);
    return logisticsFlowService.resolveDeliveryCoverageForLocations({
      brandIds,
      pickupPointsByBrand,
      deliveryLocationId,
    });
  },

  async resolveDeliveryCoverageForLocations({
    brandIds,
    pickupPointsByBrand,
    deliveryLocationId,
  }: ResolveLocationDeliveryCoverageInput): Promise<BrandDeliveryCoverage[]> {
    const pickupLocationIds = [...pickupPointsByBrand.values()].map(({ locationId }) => locationId);
    const hubIdByLocationId =
      await logisticsLocationCoverage.findPickupHubIdsByLocationId(pickupLocationIds);
    const partnerHubs = await logisticsLocationCoverage.findDeliveringHubSets({
      hubIds: [...new Set(hubIdByLocationId.values())],
      locationId: deliveryLocationId,
    });
    return buildBrandDeliveryCoverageForLocations(
      brandIds,
      pickupPointsByBrand,
      hubIdByLocationId,
      partnerHubs,
    );
  },
};

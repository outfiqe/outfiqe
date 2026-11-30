import { deliveryZoneService } from "#modules/delivery-zones/delivery-zone.service.js";

import { logisticsPickupCoverage } from "../logistics.pickup-coverage.js";
import type { BrandDeliveryCoverage, ResolveDeliveryCoverageInput } from "./flow.types.js";
import { buildBrandDeliveryCoverage } from "./flow.utils.js";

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
};

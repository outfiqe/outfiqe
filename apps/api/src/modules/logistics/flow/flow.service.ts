import { logisticsLocationCoverage } from "../logistics.location-coverage.js";
import type {
  BrandDeliveryCoverage,
  ResolveBrandDeliveryCoverageInput,
  ResolveLocationDeliveryCoverageInput,
} from "./flow.types.js";
import { buildBrandDeliveryCoverageForLocations } from "./flow.utils.js";

export const logisticsFlowService = {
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

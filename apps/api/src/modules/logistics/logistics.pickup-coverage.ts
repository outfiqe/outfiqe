import { logisticsLocationCoverage } from "./logistics.location-coverage.js";

export const logisticsPickupCoverage = {
  async isBrandPickupCovered(brandId: string): Promise<boolean> {
    const pickupPointsByBrand = await logisticsLocationCoverage.findDefaultPickupPointsByBrand([
      brandId,
    ]);
    const pickupPoint = pickupPointsByBrand.get(brandId);
    if (!pickupPoint) return false;
    return (
      (await logisticsLocationCoverage.findPickupHubForLocation(pickupPoint.locationId)) !== null
    );
  },
};

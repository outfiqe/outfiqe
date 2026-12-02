import { locationService } from "#modules/locations/location.service.js";

import type { BrandPickupPoint } from "./flow/flow.types.js";
import { logisticsLocationCoverageRepository } from "./logistics.location-coverage.repository.js";
import type {
  AreaService,
  DeliveringHubSets,
  PartnerChoice,
} from "./logistics.location-coverage.types.js";
import {
  comparePartnerRulesByPreference,
  filterPartnerRulesForPayment,
  listEligiblePartnerRules,
  pickOldestCoveringHubId,
  toPartnerChoice,
} from "./logistics.location-coverage.utils.js";

const NO_HUBS = 0;
const NO_LOCATIONS = 0;
const NO_BRANDS = 0;

const findPickupHubIdsByLocationId = async (
  locationIds: readonly string[],
): Promise<Map<string, string>> => {
  const distinctLocationIds = [...new Set(locationIds)];
  if (distinctLocationIds.length === NO_LOCATIONS) return new Map();

  const chainsByLocationId = await locationService.findChains(distinctLocationIds);
  const chainLocationIds = [...new Set([...chainsByLocationId.values()].flat())];
  const hubRules = await logisticsLocationCoverageRepository.findHubPickupRules({
    locationIds: chainLocationIds,
  });

  const hubIdsByLocationId = new Map<string, string>();
  for (const [locationId, chainIds] of chainsByLocationId) {
    const hubId = pickOldestCoveringHubId(chainIds, hubRules);
    if (hubId !== null) hubIdsByLocationId.set(locationId, hubId);
  }
  return hubIdsByLocationId;
};

const findEligiblePartnerRules = async (hubIds: readonly string[], locationId: string) => {
  if (hubIds.length === NO_HUBS) return [];
  const chainIds = await locationService.findChain(locationId);
  const partnerRules = await logisticsLocationCoverageRepository.findPartnerRules({
    hubIds,
    locationIds: chainIds,
  });
  return listEligiblePartnerRules(chainIds, partnerRules);
};

const toHubIds = (partnerRules: readonly { hubId: string }[]): Set<string> =>
  new Set(partnerRules.map(({ hubId }) => hubId));

const findDeliveringHubSets = async (params: {
  hubIds: readonly string[];
  locationId: string;
}): Promise<DeliveringHubSets> => {
  const eligibleRules = await findEligiblePartnerRules(params.hubIds, params.locationId);
  return {
    hubIdsDelivering: toHubIds(eligibleRules),
    hubIdsCollectingCash: toHubIds(filterPartnerRulesForPayment(eligibleRules, true)),
  };
};

const findDefaultPickupPointsByBrand = async (
  brandIds: readonly string[],
): Promise<Map<string, BrandPickupPoint>> => {
  if (brandIds.length === NO_BRANDS) return new Map();
  const pickupPoints = await logisticsLocationCoverageRepository.listDefaultPickupPoints(brandIds);
  return new Map(pickupPoints.map(({ brandId, ...pickupPoint }) => [brandId, pickupPoint]));
};

export const logisticsLocationCoverage = {
  findPickupHubIdsByLocationId,
  findDefaultPickupPointsByBrand,
  findDeliveringHubSets,

  async findPickupHubForLocation(locationId: string): Promise<string | null> {
    const hubIdsByLocationId = await findPickupHubIdsByLocationId([locationId]);
    return hubIdsByLocationId.get(locationId) ?? null;
  },

  async findHubIdsDeliveringToLocation(params: {
    hubIds: readonly string[];
    locationId: string;
    requiresCashOnDelivery: boolean;
  }): Promise<Set<string>> {
    const { hubIdsDelivering, hubIdsCollectingCash } = await findDeliveringHubSets(params);
    return params.requiresCashOnDelivery ? hubIdsCollectingCash : hubIdsDelivering;
  },

  async listPartnerChoicesForLocation(params: {
    hubId: string;
    locationId: string;
    requiresCod: boolean;
  }): Promise<PartnerChoice[]> {
    const eligibleRules = await findEligiblePartnerRules([params.hubId], params.locationId);
    return filterPartnerRulesForPayment(eligibleRules, params.requiresCod)
      .sort(comparePartnerRulesByPreference)
      .map(toPartnerChoice);
  },

  async describeAreaService(locationId: string): Promise<AreaService> {
    const activeHubIds = await logisticsLocationCoverageRepository.listActiveHubIds();
    const { hubIdsDelivering, hubIdsCollectingCash } = await findDeliveringHubSets({
      hubIds: activeHubIds,
      locationId,
    });
    return {
      isServed: hubIdsDelivering.size > NO_HUBS,
      canCollectCash: hubIdsCollectingCash.size > NO_HUBS,
    };
  },

  async isAreaServed(locationId: string): Promise<boolean> {
    return (await logisticsLocationCoverage.describeAreaService(locationId)).isServed;
  },

  async canCollectCashInArea(locationId: string): Promise<boolean> {
    return (await logisticsLocationCoverage.describeAreaService(locationId)).canCollectCash;
  },
};

import { locationService } from "#modules/locations/location.service.js";

import { logisticsLocationCoverageRepository } from "../logistics.location-coverage.repository.js";
import type { CoveragePartner } from "../logistics.location-coverage.types.js";
import { logisticsCoverageRepository } from "./coverage.repository.js";
import type {
  CoverageGap,
  CoverageGapsResponse,
  CoverageRuleInput,
  CoverageSnapshot,
  PartnerCoverageRuleInput,
  UnlabelledCoverageGap,
} from "./coverage.types.js";
import {
  computeCoverageGaps,
  findIntroducedGaps,
  withProposedHubPickupRules,
  withProposedPartnerRules,
} from "./coverage.utils.js";

const NO_GAPS = 0;

const loadSnapshot = async (
  countryCode: string,
  extraLocationIds: readonly string[],
): Promise<CoverageSnapshot> => {
  const [hubs, brandPickupSites, hubPickupRules, partnerRules, pricedLocationIds] =
    await Promise.all([
      logisticsCoverageRepository.listActiveHubsInCountry(countryCode),
      logisticsCoverageRepository.listBrandPickupSites(countryCode),
      logisticsLocationCoverageRepository.findHubPickupRules({ countryCode }),
      logisticsLocationCoverageRepository.findPartnerRules({ countryCode }),
      logisticsCoverageRepository.listPricedLocationIds(countryCode),
    ]);
  const chainsByLocationId = await locationService.findChains([
    ...new Set([
      ...pricedLocationIds,
      ...partnerRules.map(({ locationId }) => locationId),
      ...brandPickupSites.flatMap(({ locationId }) => (locationId === null ? [] : [locationId])),
      ...extraLocationIds,
    ]),
  ]);
  return {
    hubs,
    brandPickupSites,
    hubPickupRules,
    partnerRules,
    pricedLocationIds,
    chainsByLocationId,
  };
};

const labelGaps = async (gaps: readonly UnlabelledCoverageGap[]): Promise<CoverageGap[]> => {
  if (gaps.length === NO_GAPS) return [];
  const locationIds = gaps.flatMap(({ locationId }) => (locationId === null ? [] : [locationId]));
  const hubIds = gaps.flatMap(({ hubId }) => (hubId === null ? [] : [hubId]));
  const brandIds = gaps.flatMap(({ brandId }) => (brandId === null ? [] : [brandId]));
  const [locationDescriptions, hubs, brands] = await Promise.all([
    locationService.describeMany(locationIds),
    logisticsCoverageRepository.findHubNamesByIds(hubIds),
    logisticsCoverageRepository.findBrandNamesByIds(brandIds),
  ]);
  const labelsByLocationId = new Map(locationDescriptions.map(({ id, label }) => [id, label]));
  const namesByHubId = new Map(hubs.map(({ id, name }) => [id, name]));
  const namesByBrandId = new Map(brands.map(({ id, name }) => [id, name]));
  return gaps.map((gap) => ({
    ...gap,
    label:
      (gap.brandId === null ? undefined : namesByBrandId.get(gap.brandId)) ??
      (gap.locationId === null ? undefined : labelsByLocationId.get(gap.locationId)) ??
      (gap.hubId === null ? undefined : namesByHubId.get(gap.hubId)) ??
      "",
  }));
};

export const logisticsCoverageService = {
  async listGaps(countryCode: string): Promise<CoverageGapsResponse> {
    const snapshot = await loadSnapshot(countryCode, []);
    return { gaps: await labelGaps(computeCoverageGaps(snapshot)) };
  },

  async findGapsIntroducedByHubPickupRules(params: {
    hub: { id: string; createdAt: Date; countryCode: string };
    rules: readonly CoverageRuleInput[];
  }): Promise<CoverageGap[]> {
    const { hub, rules } = params;
    const before = await loadSnapshot(
      hub.countryCode,
      rules.map(({ locationId }) => locationId),
    );
    const after = withProposedHubPickupRules(before, hub, rules);
    return labelGaps(findIntroducedGaps(before, after));
  },

  async findGapsIntroducedByPartnerRules(params: {
    partner: CoveragePartner;
    countryCode: string;
    hubId: string;
    rules: readonly PartnerCoverageRuleInput[];
  }): Promise<CoverageGap[]> {
    const { partner, countryCode, hubId, rules } = params;
    const before = await loadSnapshot(
      countryCode,
      rules.map(({ locationId }) => locationId),
    );
    const after = withProposedPartnerRules(before, { partner, hubId, rules });
    return labelGaps(findIntroducedGaps(before, after));
  },
};

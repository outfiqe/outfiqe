import { prisma } from "#db/prisma.js";
import type { Prisma } from "#generated/prisma/client.js";

import type { HubPickupRule, PartnerCoverageRule } from "./logistics.location-coverage.types.js";

type CoverageScope = {
  locationIds?: readonly string[];
  hubIds?: readonly string[];
  countryCode?: string;
};

const toHubScope = ({ hubIds, countryCode }: CoverageScope): Prisma.HubWhereInput => ({
  isActive: true,
  ...(hubIds ? { id: { in: [...hubIds] } } : {}),
  ...(countryCode ? { countryCode } : {}),
});

const partnerRuleSelect = {
  hubId: true,
  locationId: true,
  isExcluded: true,
  priority: true,
  createdAt: true,
  partner: {
    select: {
      id: true,
      name: true,
      adapterKey: true,
      isActive: true,
      supportsCod: true,
      accounts: { where: { isActive: true }, select: { id: true, hubId: true } },
    },
  },
} satisfies Prisma.DeliveryPartnerCoverageSelect;

export const logisticsLocationCoverageRepository = {
  async findHubPickupRules(scope: CoverageScope): Promise<HubPickupRule[]> {
    const rules = await prisma.hubPickupCoverage.findMany({
      where: {
        hub: toHubScope(scope),
        ...(scope.locationIds ? { locationId: { in: [...scope.locationIds] } } : {}),
      },
      select: {
        hubId: true,
        locationId: true,
        isExcluded: true,
        hub: { select: { createdAt: true } },
      },
    });
    return rules.map(({ hub, ...rule }) => ({ ...rule, hubCreatedAt: hub.createdAt }));
  },

  async findPartnerRules(scope: CoverageScope): Promise<PartnerCoverageRule[]> {
    const rules = await prisma.deliveryPartnerCoverage.findMany({
      where: {
        hub: toHubScope(scope),
        partner: { isActive: true },
        ...(scope.locationIds ? { locationId: { in: [...scope.locationIds] } } : {}),
      },
      select: partnerRuleSelect,
    });
    return rules.map(({ partner: { accounts, ...partner }, ...rule }) => ({
      ...rule,
      partner: { ...partner, activeAccounts: accounts },
    }));
  },

  async listDefaultPickupPoints(brandIds: readonly string[]) {
    const pickupLocations = await prisma.brandPickupLocation.findMany({
      where: {
        brandId: { in: [...brandIds] },
        isDefault: true,
        isActive: true,
        locationId: { not: null },
      },
      select: { id: true, brandId: true, locationId: true },
    });
    return pickupLocations.flatMap(({ id, brandId, locationId }) =>
      locationId === null ? [] : [{ brandId, pickupLocationId: id, locationId }],
    );
  },

  async listActiveHubIds(): Promise<string[]> {
    const hubs = await prisma.hub.findMany({ where: { isActive: true }, select: { id: true } });
    return hubs.map(({ id }) => id);
  },
};

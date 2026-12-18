import { pickNearestAssignment } from "#modules/locations/location.utils.js";

import type {
  HubPickupRule,
  PartnerChoice,
  PartnerCoverageRule,
} from "./logistics.location-coverage.types.js";

const KEY_SEPARATOR = ":";

const toPartnerHubKey = ({ partner, hubId }: PartnerCoverageRule): string =>
  `${partner.id}${KEY_SEPARATOR}${hubId}`;

const groupRulesByOwner = <Rule extends { locationId: string }>(
  rules: readonly Rule[],
  toOwnerKey: (rule: Rule) => string,
): Map<string, Map<string, Rule>> => {
  const rulesByOwner = new Map<string, Map<string, Rule>>();
  for (const rule of rules) {
    const ownerKey = toOwnerKey(rule);
    const ownerRules = rulesByOwner.get(ownerKey) ?? new Map<string, Rule>();
    ownerRules.set(rule.locationId, rule);
    rulesByOwner.set(ownerKey, ownerRules);
  }
  return rulesByOwner;
};

const hasActiveAccountAtHub = ({ partner, hubId }: PartnerCoverageRule): boolean =>
  partner.activeAccounts.some((account) => account.hubId === hubId);

export const listCoveringHubRules = (
  chainIds: string[],
  hubRules: readonly HubPickupRule[],
): HubPickupRule[] => {
  const decidingRules = [...groupRulesByOwner(hubRules, ({ hubId }) => hubId).values()].flatMap(
    (rulesByLocationId) => {
      const decidingRule = pickNearestAssignment(chainIds, rulesByLocationId);
      return decidingRule === null ? [] : [decidingRule];
    },
  );
  return decidingRules.filter(({ isExcluded }) => !isExcluded);
};

export const compareHubsOldestFirst = (first: HubPickupRule, second: HubPickupRule): number =>
  first.hubCreatedAt.getTime() - second.hubCreatedAt.getTime() ||
  first.hubId.localeCompare(second.hubId);

export const pickOldestCoveringHubId = (
  chainIds: string[],
  hubRules: readonly HubPickupRule[],
): string | null => {
  const [oldestCoveringRule] = listCoveringHubRules(chainIds, hubRules).sort(
    compareHubsOldestFirst,
  );
  return oldestCoveringRule?.hubId ?? null;
};

export const listEligiblePartnerRules = (
  chainIds: string[],
  partnerRules: readonly PartnerCoverageRule[],
): PartnerCoverageRule[] => {
  const decidingRules = [...groupRulesByOwner(partnerRules, toPartnerHubKey).values()].flatMap(
    (rulesByLocationId) => {
      const decidingRule = pickNearestAssignment(chainIds, rulesByLocationId);
      return decidingRule === null ? [] : [decidingRule];
    },
  );
  return decidingRules.filter(
    (rule) => !rule.isExcluded && rule.partner.isActive && hasActiveAccountAtHub(rule),
  );
};

export const filterPartnerRulesForPayment = (
  partnerRules: readonly PartnerCoverageRule[],
  requiresCashOnDelivery: boolean,
): PartnerCoverageRule[] =>
  requiresCashOnDelivery
    ? partnerRules.filter(({ partner }) => partner.supportsCod)
    : [...partnerRules];

export const comparePartnerRulesByPreference = (
  first: PartnerCoverageRule,
  second: PartnerCoverageRule,
): number =>
  first.priority - second.priority ||
  first.createdAt.getTime() - second.createdAt.getTime() ||
  first.partner.id.localeCompare(second.partner.id);

export const toPartnerChoice = ({ partner, hubId }: PartnerCoverageRule): PartnerChoice => ({
  partner: {
    id: partner.id,
    name: partner.name,
    adapterKey: partner.adapterKey,
    accounts: partner.activeAccounts
      .filter((account) => account.hubId === hubId)
      .map(({ id }) => ({ id })),
  },
});
